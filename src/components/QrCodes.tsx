import * as Brightness from 'expo-brightness';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { SafeAreaView } from 'react-native-safe-area-context';

import { tint } from '@/lib/appearance';
import {
  MAX_CUSTOM_QR,
  MAX_QR_CONTENT,
  MAX_QR_NAME,
  type CustomQr,
  type Look,
} from '@/lib/model';
import { useStore } from '@/lib/store';
import { Icon as Ionicons } from '@/ui/Icon';
import { Button, IconButton } from '@/ui/kit';
import { Text, TextInput } from '@/ui/Text';
import { makeStyles, useColors } from '@/ui/theme';

/** Код открывается на весь экран: белый фон, максимальная яркость, пока он на экране. */
function QrViewer({ qr, onClose }: { qr: CustomQr | null; onClose: () => void }) {
  const styles = useStyles();
  useEffect(() => {
    if (!qr) return;
    let previous: number | null = null;
    let cancelled = false;
    Brightness.getBrightnessAsync()
      .then((value) => {
        if (cancelled) return;
        previous = value;
        return Brightness.setBrightnessAsync(1);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (previous !== null) Brightness.setBrightnessAsync(previous).catch(() => {});
    };
  }, [qr]);

  return (
    <Modal visible={!!qr} animationType="fade" onRequestClose={onClose}>
      <SafeAreaView
        style={styles.viewer}
        accessibilityViewIsModal
        onAccessibilityEscape={onClose}>
        {qr && (
          <>
            <Text accessibilityRole="header" style={styles.viewerTitle}>
              {qr.name}
            </Text>
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel={`QR-код «${qr.name}»`}
              style={styles.viewerCode}>
              <QRCode value={qr.content} size={280} backgroundColor="#ffffff" color="#000000" />
            </View>
            <Text style={styles.viewerHint}>Яркость экрана увеличена. Поднесите код к сканеру.</Text>
            <View style={styles.viewerButton}>
              <Button label="Закрыть" icon="close" onPress={onClose} />
            </View>
          </>
        )}
      </SafeAreaView>
    </Modal>
  );
}

/** Окно добавления и редактирования своего QR-кода. */
function QrEditor({
  open,
  qr,
  index,
  total,
  onClose,
}: {
  open: boolean;
  qr: CustomQr | null;
  index: number;
  total: number;
  onClose: () => void;
}) {
  return (
    <Modal visible={open} animationType="slide" onRequestClose={onClose}>
      {open && <EditorForm qr={qr} index={index} total={total} onClose={onClose} />}
    </Modal>
  );
}

function EditorForm({
  qr,
  index,
  total,
  onClose,
}: {
  qr: CustomQr | null;
  index: number;
  total: number;
  onClose: () => void;
}) {
  const styles = useStyles();
  const C = useColors();
  const store = useStore();
  // Форма монтируется заново при каждом открытии, поэтому поля сразу получают значения кода.
  const [name, setName] = useState(qr?.name ?? '');
  const [content, setContent] = useState(qr?.content ?? '');
  const [error, setError] = useState('');

  const save = () => {
    if (!name.trim()) return fail('Введите название кода.');
    if (!content.trim()) return fail('Введите текст или ссылку для кода.');
    if (qr) store.updateQr(qr.id, name, content);
    else store.addQr(name, content);
    AccessibilityInfo.announceForAccessibility(qr ? 'QR-код сохранён.' : 'QR-код добавлен.');
    onClose();
  };
  const fail = (message: string) => {
    setError(message);
    AccessibilityInfo.announceForAccessibility(message);
  };
  const remove = () => {
    if (!qr) return;
    store.removeQr(qr.id);
    AccessibilityInfo.announceForAccessibility(`QR-код «${qr.name}» удалён.`);
    onClose();
  };

  return (
    <>
      <SafeAreaView
        style={[styles.editor, { backgroundColor: C.bg }]}
        accessibilityViewIsModal
        onAccessibilityEscape={onClose}>
        <View style={styles.editorHeader}>
          <Text accessibilityRole="header" style={[styles.editorTitle, { color: C.text }]}>
            {qr ? 'Свой QR-код' : 'Добавить QR-код'}
          </Text>
          <IconButton icon="close" label="Закрыть без сохранения" onPress={onClose} />
        </View>
        <ScrollView contentContainerStyle={styles.editorBody} keyboardShouldPersistTaps="handled">
          <Text style={[styles.label, { color: C.text }]} nativeID="qr-name-label">
            Название
          </Text>
          <TextInput
            underlineColorAndroid="transparent"
            value={name}
            onChangeText={setName}
            maxLength={MAX_QR_NAME}
            placeholder="Например, Библиотека"
            accessibilityLabelledBy="qr-name-label"
            accessibilityLabel="Название QR-кода"
            style={[styles.input, { backgroundColor: C.card, borderColor: C.border }]}
          />
          <Text style={[styles.label, { color: C.text }]} nativeID="qr-content-label">
            Текст или ссылка
          </Text>
          <TextInput
            underlineColorAndroid="transparent"
            value={content}
            onChangeText={setContent}
            maxLength={MAX_QR_CONTENT}
            multiline
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="Например, https://example.com/pass"
            accessibilityLabelledBy="qr-content-label"
            accessibilityLabel="Текст или ссылка для QR-кода"
            style={[styles.input, styles.inputMulti, { backgroundColor: C.card, borderColor: C.border }]}
          />
          {error ? (
            <Text accessibilityLiveRegion="polite" style={[styles.error, { color: C.danger }]}>
              {error}
            </Text>
          ) : null}
          <Button label="Сохранить" icon="checkmark" onPress={save} />
          {qr && (
            <>
              <View style={styles.moveRow}>
                <Button
                  label="Выше"
                  icon="arrow-up"
                  variant="secondary"
                  disabled={index <= 0}
                  style={styles.moveButton}
                  accessibilityLabel={`Поднять код «${qr.name}» выше`}
                  onPress={() => store.moveQr(qr.id, -1)}
                />
                <Button
                  label="Ниже"
                  icon="arrow-down"
                  variant="secondary"
                  disabled={index >= total - 1}
                  style={styles.moveButton}
                  accessibilityLabel={`Опустить код «${qr.name}» ниже`}
                  onPress={() => store.moveQr(qr.id, 1)}
                />
              </View>
              <Button label="Удалить код" icon="trash-outline" variant="danger" onPress={remove} />
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </>
  );
}

/** Свои QR-коды внутри виджета «Мои QR-коды»: список, показ на весь экран, добавление и правка. */
export function CustomQrList({ look }: { look: Look }) {
  const styles = useStyles();
  const { qrCodes } = useStore();
  const [viewing, setViewing] = useState<CustomQr | null>(null);
  const [editing, setEditing] = useState<{ qr: CustomQr | null } | null>(null);
  const t = look.text;
  const minHeight = Math.max(52, t * 3.4);
  const border = tint(look.primary, 0.45, look.surface);
  const editIndex = editing?.qr ? qrCodes.findIndex((q) => q.id === editing.qr!.id) : -1;
  // Редактируем актуальную версию кода из хранилища, а не копию на момент открытия.
  const current = editing?.qr ? (qrCodes.find((q) => q.id === editing.qr!.id) ?? null) : null;

  return (
    <>
      {qrCodes.map((qr) => (
        <View key={qr.id} style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${qr.name}, свой QR-код`}
            accessibilityHint="Откроет код на весь экран"
            onPress={() => setViewing(qr)}
            style={({ pressed }) => [
              styles.option,
              { borderColor: border, minHeight },
              pressed && { opacity: 0.8 },
            ]}>
            <Ionicons name="qr-code-outline" size={Math.round(t * 1.5)} color={look.primary} />
            <Text style={{ flex: 1, color: look.onSurface, fontSize: t }}>{qr.name}</Text>
            <Ionicons name="expand-outline" size={Math.round(t * 1.3)} color={look.muted} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Изменить код «${qr.name}»`}
            onPress={() => setEditing({ qr })}
            style={({ pressed }) => [
              styles.editButton,
              { borderColor: border, minHeight, minWidth: minHeight },
              pressed && { opacity: 0.8 },
            ]}>
            <Ionicons name="create-outline" size={Math.round(t * 1.4)} color={look.primary} />
          </Pressable>
        </View>
      ))}
      {qrCodes.length < MAX_CUSTOM_QR && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Добавить QR-код"
          onPress={() => setEditing({ qr: null })}
          style={({ pressed }) => [
            styles.option,
            { borderColor: look.primary, minHeight, borderStyle: 'dashed' },
            pressed && { opacity: 0.8 },
          ]}>
          <Ionicons name="add" size={Math.round(t * 1.5)} color={look.primary} />
          <Text style={{ flex: 1, color: look.primary, fontSize: t, fontWeight: '600' }}>
            Добавить QR-код
          </Text>
        </Pressable>
      )}
      <QrViewer qr={viewing} onClose={() => setViewing(null)} />
      <QrEditor
        open={!!editing}
        qr={current}
        index={editIndex}
        total={qrCodes.length}
        onClose={() => setEditing(null)}
      />
    </>
  );
}

const useStyles = makeStyles(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
    option: {
      flex: 1,
      borderWidth: 1.5,
      borderRadius: 14,
      paddingHorizontal: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    editButton: {
      borderWidth: 1.5,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    viewer: { flex: 1, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', gap: 20, padding: 24 },
    viewerTitle: { fontSize: 24, fontWeight: '700', color: '#000000', textAlign: 'center' },
    viewerCode: { padding: 16, backgroundColor: '#ffffff' },
    viewerHint: { fontSize: 16, color: '#333333', textAlign: 'center' },
    viewerButton: { alignSelf: 'stretch' },
    editor: { flex: 1 },
    editorHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 8,
    },
    editorTitle: { flex: 1, fontSize: 22, fontWeight: '700' },
    editorBody: { padding: 16, gap: 12 },
    label: { fontSize: 16, fontWeight: '600' },
    input: {
      borderWidth: 1,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 17,
      minHeight: 52,
    },
    inputMulti: { minHeight: 110, textAlignVertical: 'top' },
    error: { fontSize: 16, fontWeight: '600' },
    moveRow: { flexDirection: 'row', gap: 10 },
    moveButton: { flex: 1 },
  }),
);
