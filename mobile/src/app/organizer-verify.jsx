import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
} from 'react-native';
import { Text } from '../components/Type';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Screen, Field, Button, Chip, Notice, Loading } from '../components/ui';
import { useColors } from '../context/ThemeContext';
import { radius, shadow } from '../theme';
import { becomeOrganizer, submitOrganizerVerification } from '../lib/api';
import { uploadPrivateDoc, verifyOrganizerIdentity, safeName } from '../lib/upload';
import { useAuth } from '../context/AuthContext';

const ID_TYPES = ['National ID', 'Passport', "Driver's licence", 'Voter card'];
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

function photoProblem(asset) {
  const type = String(asset?.mimeType || 'image/jpeg').toLowerCase();
  if (!PHOTO_TYPES.includes(type)) return 'Choose a JPG or PNG photo.';
  if (asset?.fileSize && asset.fileSize > MAX_PHOTO_BYTES) {
    return 'That photo is larger than 10 MB. Choose a smaller photo.';
  }
  if (asset?.width && asset?.height && Math.min(asset.width, asset.height) < 200) {
    return 'That photo is too small to check. Choose a clearer, larger photo.';
  }
  return '';
}

export default function OrganizerVerifyScreen() {
  const router = useRouter();
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { user, profile, displayName } = useAuth();
  const [form, setForm] = useState({
    legalName: '',
    phone: '',
    idType: ID_TYPES[0],
    idNumber: '',
    idDocumentUrl: '',
    organizationName: '',
    eventEvidence: '',
    eventEvidenceUrl: '',
  });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState('');
  const [error, setError] = useState('');
  const [livenessUrls, setLivenessUrls] = useState([]);
  const [livenessPreviews, setLivenessPreviews] = useState([]);
  // Local previews so the organizer can check the photo before sending it.
  const [previews, setPreviews] = useState({ id: '', evidence: '' });

  useEffect(() => {
    if (profile) {
      setForm((p) => ({ ...p, legalName: p.legalName || profile.displayName || displayName || '' }));
    }
  }, [profile, displayName]);

  const set = (key, value) => setForm((p) => ({ ...p, [key]: value }));
  const status = profile?.organizerStatus || 'none';
  const organizer = profile?.role === 'organizer' || profile?.role === 'admin';
  const decision = profile?.verificationDecision;

  const pickAndUpload = async (kind) => {
    setError('');
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        return setError('Allow photo access in your phone settings to choose a photo.');
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      const problem = photoProblem(asset);
      if (problem) return setError(problem);
      setUploading(kind);
      const name = safeName(asset.fileName || `photo-${Date.now()}.jpg`);
      const type = asset.mimeType || 'image/jpeg';
      const token = await user.getIdToken();
      const ref = await uploadPrivateDoc(token, { uri: asset.uri, name, type });
      setForm((p) => ({ ...p, [kind === 'id' ? 'idDocumentUrl' : 'eventEvidenceUrl']: ref }));
      setPreviews((p) => ({ ...p, [kind]: asset.uri }));
    } catch (e) {
      setError(e?.message || 'Upload failed. Check your connection and try again.');
    } finally {
      setUploading('');
    }
  };

  const LIVENESS_STEPS = [
    'Look straight at the camera',
    'Turn your head a little to the left',
    'Turn your head a little to the right',
  ];

  const takeLivenessPhoto = async () => {
    setError('');
    const step = livenessUrls.length;
    if (step >= 3) return;
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        return setError('Allow camera access in your phone settings to do the liveness check.');
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        cameraType: ImagePicker.CameraType.front,
        quality: 0.7,
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      const problem = photoProblem(asset);
      if (problem) return setError(problem);
      setUploading('liveness');
      const name = safeName(asset.fileName || `liveness-${step + 1}.jpg`);
      const type = asset.mimeType || 'image/jpeg';
      const token = await user.getIdToken();
      const ref = await uploadPrivateDoc(token, { uri: asset.uri, name, type });
      setLivenessUrls((prev) => (prev.length === step ? [...prev, ref] : prev));
      setLivenessPreviews((prev) => (prev.length === step ? [...prev, asset.uri] : prev));
    } catch (e) {
      setError(e?.message || 'Could not take the liveness photo. Try again.');
    } finally {
      setUploading('');
    }
  };

  const resetLiveness = () => {
    setLivenessUrls([]);
    setLivenessPreviews([]);
  };

  const submit = async () => {
    setError('');
    if (!form.legalName.trim()) return setError('Enter your full legal name.');
    if (!form.phone.trim()) return setError('Enter a phone number we can reach you on.');
    if (!form.idNumber.trim()) return setError('Enter your ID number.');
    if (!form.idDocumentUrl.trim()) return setError('Add a photo of your ID document.');
    if (!form.eventEvidence.trim()) return setError('Describe the event or events you plan to host.');
    if (livenessUrls.length !== 3) return setError('Complete the liveness check before you send your details.');

    setBusy(true);
    let checks;
    try {
      const token = await user.getIdToken();
      checks = await verifyOrganizerIdentity(token, {
        legalName: form.legalName.trim(),
        idType: form.idType,
        idNumber: form.idNumber.trim(),
        idDocumentUrl: form.idDocumentUrl.trim(),
        livenessUrls,
      });
    } catch (e) {
      const reasons = Array.isArray(e?.reasons) ? e.reasons : [e?.message || 'Could not check your details. Try again.'];
      setError(reasons.slice(0, 3).join(' '));
      setBusy(false);
      return;
    }

    try {
      await submitOrganizerVerification(user.uid, {
        legalName: form.legalName.trim(),
        phone: form.phone.trim(),
        idType: form.idType,
        idNumber: form.idNumber.trim(),
        idDocumentUrl: form.idDocumentUrl.trim(),
        organizationName: form.organizationName.trim(),
        eventEvidence: form.eventEvidence.trim(),
        eventEvidenceUrl: form.eventEvidenceUrl.trim(),
        livenessUrls,
        check: checks,
      });
      router.replace('/profile');
    } catch (e) {
      const message = e?.code === 'permission-denied'
        ? 'We could not save your details because the request was refused. Make sure the latest Firestore rules are published, then try again.'
        : 'Your details passed the check, but we could not send them. Check your connection and try again.';
      setError(message);
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    setError('');
    try {
      await becomeOrganizer(user.uid);
    } catch (e) {
      setError('Could not start the verification. Please try again.');
    }
  };

  const formOpen = status === 'unverified' || status === 'rejected';

  if (!profile) {
    return (
      <Screen>
        <Loading label="Loading your profile..." />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, marginBottom: 14 }}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={10}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text, marginLeft: 10 }}>Organizer verification</Text>
      </View>

      <Text style={styles.intro}>
        We check every organizer before their events go live. Your details are only seen by the EventPadi review team. Documents are kept private and open with a short-lived link for you and the reviewer only.
      </Text>

      <Notice type="error" message={error} onClose={() => setError('')} />

      {status === 'pending' ? (
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>Under review</Text>
          <Text style={styles.infoText}>We are checking your details. You will get a decision soon. You can create events once approved.</Text>
        </View>
      ) : null}

      {status === 'verified' ? (
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>You are a verified organizer</Text>
          <Text style={styles.infoText}>You can create events. Each new event is reviewed before it is published.</Text>
          <Button title="Create an event" onPress={() => router.push('/create-event')} style={{ marginTop: 12 }} />
        </View>
      ) : null}

      {!organizer ? (
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>Become an organizer</Text>
          <Text style={styles.infoText}>Your account is an event goer account. Switch to an organizer account to verify your identity and host events.</Text>
          <Button title="Become an organizer" onPress={start} style={{ marginTop: 12 }} />
        </View>
      ) : null}

      {status === 'rejected' && decision ? (
        <View style={[styles.infoCard, { borderColor: colors.danger }]}>
          <Text style={[styles.infoTitle, { color: colors.danger }]}>Your last verification was not approved</Text>
          {decision.note ? <Text style={styles.infoText}>Reviewer note: {decision.note}</Text> : null}
          <Text style={styles.infoText}>Check your details below and send them again.</Text>
        </View>
      ) : null}

      {formOpen ? (
        <>
          <Text style={styles.section}>1. Your identity</Text>
          <Field label="Full legal name" placeholder="As it appears on your ID" value={form.legalName} onChangeText={(v) => set('legalName', v)} />
          <Field label="Phone number" placeholder="e.g. 0801 234 5678" keyboardType="phone-pad" value={form.phone} onChangeText={(v) => set('phone', v)} />
          <Text style={styles.label}>ID type</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
            {ID_TYPES.map((t) => (
              <Chip key={t} label={t} active={form.idType === t} onPress={() => set('idType', t)} />
            ))}
          </ScrollView>
          <Field label="ID number" placeholder="Your ID document number" value={form.idNumber} onChangeText={(v) => set('idNumber', v)} />
          <Text style={styles.label}>ID document photo (front)</Text>
          <TouchableOpacity style={styles.uploadBox} onPress={() => pickAndUpload('id')} disabled={uploading !== ''} activeOpacity={0.85}>
            <Ionicons name={form.idDocumentUrl ? 'checkmark-circle' : 'cloud-upload-outline'} size={20} color={colors.primary} />
            <Text style={styles.uploadText}>
              {uploading === 'id' ? 'Uploading...' : form.idDocumentUrl ? 'Document added. Tap to replace.' : 'Choose a clear photo of the front'}
            </Text>
          </TouchableOpacity>
          {previews.id ? (
            <View style={styles.previewWrap}>
              <Image source={{ uri: previews.id }} style={styles.preview} resizeMode="contain" />
              <Text style={styles.previewNote}>
                Check this photo. All four corners, your face and the ID number must be clear. Tap the box above to change it.
              </Text>
            </View>
          ) : null}
          <Text style={styles.small}>Choose a JPG or PNG photo up to 10 MB. Blurry photos are not accepted. All four corners and your face must show.</Text>

          <Text style={styles.section}>2. About your events</Text>
          <Field label="Organization or brand name (optional)" placeholder="e.g. Lagos Creators Club" value={form.organizationName} onChangeText={(v) => set('organizationName', v)} />
          <Field
            label="Tell us about the event you plan to host"
            placeholder="Event name, date, venue, what guests will do, and why you are the right host."
            value={form.eventEvidence}
            onChangeText={(v) => set('eventEvidence', v)}
            multiline
          />
          <Text style={styles.label}>Evidence (optional): flyer, proposal, or letter</Text>
          <TouchableOpacity style={styles.uploadBox} onPress={() => pickAndUpload('evidence')} disabled={uploading !== ''} activeOpacity={0.85}>
            <Ionicons name={form.eventEvidenceUrl ? 'checkmark-circle' : 'image-outline'} size={20} color={colors.primary} />
            <Text style={styles.uploadText}>
              {uploading === 'evidence' ? 'Uploading...' : form.eventEvidenceUrl ? 'Evidence added. Tap to replace.' : 'Choose a photo of your evidence'}
            </Text>
          </TouchableOpacity>
          {previews.evidence ? (
            <View style={styles.previewWrap}>
              <Image source={{ uri: previews.evidence }} style={styles.preview} resizeMode="contain" />
              <Text style={styles.previewNote}>Check this evidence photo. Tap the box above to change it.</Text>
            </View>
          ) : null}

          <Text style={styles.section}>3. Liveness check</Text>
          <Text style={styles.infoText}>
            Take 3 live photos with your front camera. Look straight, then turn your head a little to the left, then a little to the right. Do not turn to a full side view. Keep your whole face in the frame.
          </Text>
          {livenessUrls.length === 3 ? (
            <View style={styles.infoCard}>
              <Text style={[styles.uploadText, { color: colors.success || '#059669', marginLeft: 0 }]}>Liveness photos added (3 of 3)</Text>
              {livenessPreviews.length ? (
                <View style={styles.thumbRow}>
                  {livenessPreviews.map((uri, i) => (
                    <Image key={`${uri}-${i}`} source={{ uri }} style={styles.thumb} resizeMode="cover" />
                  ))}
                </View>
              ) : null}
              <TouchableOpacity onPress={resetLiveness} disabled={uploading !== '' || busy} activeOpacity={0.8}>
                <Text style={{ marginTop: 8, color: colors.primary, fontWeight: '700', fontSize: 13 }}>Start the liveness check again</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <Text style={[styles.label, { color: colors.primary }]}>
                Step {livenessUrls.length + 1} of 3: {LIVENESS_STEPS[livenessUrls.length]}
              </Text>
              <TouchableOpacity style={styles.uploadBox} onPress={takeLivenessPhoto} disabled={uploading !== '' || busy} activeOpacity={0.85}>
                <Ionicons name="camera-outline" size={20} color={colors.primary} />
                <Text style={styles.uploadText}>
                  {uploading === 'liveness' ? 'Uploading photo...' : `Take live photo ${livenessUrls.length + 1} of 3`}
                </Text>
              </TouchableOpacity>
            </>
          )}

          <Button title={busy ? 'Checking your ID and liveness...' : 'Send for review'} onPress={submit} loading={busy} disabled={uploading !== ''} style={{ marginTop: 16 }} />
          <Text style={styles.small}>By sending this you confirm the details are true. False details can lead to a removed account.</Text>
        </>
      ) : null}
    </Screen>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
    intro: { fontSize: 13, color: colors.muted, lineHeight: 19, marginBottom: 14 },
    infoCard: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: 16,
      marginBottom: 14,
      borderWidth: 1,
      borderColor: colors.border,
      ...shadow,
    },
    infoTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
    infoText: { fontSize: 13, color: colors.muted, lineHeight: 19, marginTop: 4 },
    section: { fontSize: 16, fontWeight: '800', color: colors.text, marginTop: 10, marginBottom: 10 },
    label: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: 6 },
    uploadBox: {
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: colors.border,
      borderRadius: radius.md,
      padding: 14,
      marginBottom: 12,
      backgroundColor: colors.card,
    },
    uploadText: { marginLeft: 8, fontSize: 13, color: colors.text, fontWeight: '600', flex: 1 },
    small: { fontSize: 11, color: colors.muted, lineHeight: 16, marginTop: 10, marginBottom: 20 },
    previewWrap: {
      backgroundColor: colors.card,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 10,
      marginBottom: 10,
    },
    preview: { width: '100%', height: 190, borderRadius: radius.sm, backgroundColor: colors.soft },
    previewNote: { fontSize: 11, color: colors.muted, lineHeight: 16, marginTop: 8 },
    thumbRow: { flexDirection: 'row', marginTop: 10 },
    thumb: { width: 52, height: 52, borderRadius: radius.sm, marginRight: 8, backgroundColor: colors.soft },
  });
