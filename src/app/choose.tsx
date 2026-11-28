import { Icon as Ionicons } from '@/ui/Icon';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { makeStyles, useColors } from '@/ui/theme';
import { Stagger } from '@/ui/motion';
import { Text } from '@/ui/Text';

import { WidgetCard } from '@/components/WidgetCard';
import { WidgetView } from '@/components/WidgetView';
import { normalizeAppearance } from '@/lib/appearance';
import { parseFile, validateConfig } from '@/lib/configFormat';
import { resolveLook, templateConfig, templates, type Config } from '@/lib/model';
import { useStore } from '@/lib/store';
import { Button, Card, SectionTitle, confirmAction, confirmUnsaved } from '@/ui/kit';

/** Уменьшенное превью: первые два виджета в оформлении шаблона. */
function Preview({ config }: { config: Config }) {
  const styles = useStyles();
  const C = useColors();
  const look = resolveLook(config.theme, normalizeAppearance(config.appearance), C.dark);
  const small = { ...look, text: Math.min(look.text, 15) };
  return (
    <View
      style={styles.preview}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {config.widgets.slice(0, 2).map((w) => (
        <WidgetCard key={w.id} type={w.type} look={small} style={styles.previewWidget}>
          {(lk) => <WidgetView type={w.type} look={lk} />}
        </WidgetCard>
      ))}
    </View>
  );
}

export default function ChooseScreen() {
  const styles = useStyles();
  const C = useColors();
  const store = useStore();
  const router = useRouter();
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [previewOf, setPreviewOf] = useState<string | null>(null);
  const [imported, setImported] = useState<Config | null>(null);
  const [importError, setImportError] = useState('');

  const pickFile = async () => {
    setImportError('');
    setImported(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/json',
          'application/yaml',
          'text/yaml',
          'application/xml',
          'text/xml',
          '*/*',
        ],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (asset.size && asset.size > 2_000_000)
        throw new Error('Размер файла не должен превышать 2 МБ.');
      const text = await new File(asset.uri).text();
      const checked = validateConfig(await parseFile(asset.name, text));
      if (!checked.ok)
        throw new Error(
          `В файле нет корректной конфигурации интерфейса. ${checked.errors.slice(0, 3).join(' ')}`,
        );
      setImported(checked.config);
      AccessibilityInfo.announceForAccessibility(
        `Файл проверен: «${checked.config.name}», виджетов ${checked.config.widgets.length}.`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось прочитать файл.';
      setImportError(message);
      AccessibilityInfo.announceForAccessibility(message);
    }
  };

  /** Перед заменой текущего интерфейса спрашиваем, что делать с несохранёнными правками. */
  const guardUnsaved = (proceed: () => void, afterSave: () => void = proceed) => {
    if (!store.dirty) return proceed();
    confirmUnsaved(
      store.name,
      () => {
        if (store.save()) afterSave();
        else Alert.alert('Введите название интерфейса', 'Без названия интерфейс нельзя сохранить.');
      },
      proceed,
    );
  };

  const apply = (config: Config) =>
    guardUnsaved(
      () => {
        store.apply(config);
        AccessibilityInfo.announceForAccessibility(`Интерфейс «${config.name}» применён.`);
        router.navigate('/');
      },
      // Открытый интерфейс только что сохранён вместе с правками: повторно применять
      // его старую копию нельзя — она откатит эти правки.
      config.id === store.activeId ? () => router.navigate('/') : undefined,
    );

  const confirmDelete = (config: Config) =>
    confirmAction(
      'Удалить интерфейс?',
      `«${config.name}» будет удалён с этого устройства.`,
      'Удалить',
      () => store.deleteSaved(config.id),
    );

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Stagger>
        <SectionTitle count={store.saved.length}>Сохранённые</SectionTitle>
        {store.saved.map((config) => (
          <Card key={config.id} style={styles.savedCard}>
            <View style={styles.savedHeader}>
              <Text style={styles.cardTitle}>{config.name}</Text>
              {store.activeId === config.id && (
                <View style={styles.activeBadge}>
                  <Text style={styles.activeText}>Текущий</Text>
                </View>
              )}
            </View>
            <Text style={styles.meta}>
              Виджетов: {config.widgets.length} · сохранён на этом устройстве
            </Text>
            <View style={styles.actions}>
              <Button
                label="Применить"
                accessibilityLabel={`Применить интерфейс «${config.name}»`}
                icon="checkmark"
                onPress={() => apply(config)}
                style={styles.actionButton}
              />
              <Button
                label="Удалить"
                accessibilityLabel={`Удалить интерфейс «${config.name}»`}
                icon="trash-outline"
                variant="danger"
                style={styles.actionButton}
                onPress={() => confirmDelete(config)}
              />
            </View>
          </Card>
        ))}
        <Card style={styles.savedCard}>
          <Text accessibilityRole="header" style={styles.cardTitle}>
            Импорт из файла
          </Text>
          <Text style={styles.meta}>
            Файл JSON, YAML или XML из веб-версии конструктора или из «Поделиться настройками».
          </Text>
          <Button
            label="Выбрать файл"
            icon="document-outline"
            variant="secondary"
            onPress={pickFile}
          />
          {importError ? (
            <View style={styles.error} accessibilityLiveRegion="assertive">
              <Ionicons name="alert-circle" size={20} color={C.danger} />
              <Text style={styles.errorText}>{importError}</Text>
            </View>
          ) : null}
          {imported && (
            <View style={styles.gap}>
              <Text style={styles.cardTitle}>{imported.name}</Text>
              <Text style={styles.meta}>Файл проверен · виджетов: {imported.widgets.length}</Text>
              <Preview config={imported} />
              <View style={styles.actions}>
                <Button
                  label="Применить"
                  icon="checkmark"
                  style={styles.actionButton}
                  accessibilityHint="Добавит интерфейс в сохранённые и откроет его"
                  onPress={() =>
                    guardUnsaved(() => {
                      store.importConfig(imported);
                      AccessibilityInfo.announceForAccessibility(
                        `Интерфейс «${imported.name}» импортирован.`,
                      );
                      setImported(null);
                      router.navigate('/');
                    })
                  }
                />
                <Button
                  label="Отмена"
                  variant="secondary"
                  style={styles.actionButton}
                  onPress={() => setImported(null)}
                />
              </View>
            </View>
          )}
        </Card>

        <Button
          label="Новый интерфейс"
          icon="add"
          variant="secondary"
          onPress={() =>
            guardUnsaved(() => {
              store.newInterface();
              router.navigate('/');
            })
          }
        />

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: templatesOpen }}
          accessibilityLabel={`Шаблоны, ${templates.length}`}
          onPress={() => setTemplatesOpen(!templatesOpen)}
          style={styles.disclosure}>
          <SectionTitle count={templates.length}>Шаблоны</SectionTitle>
          <Ionicons name={templatesOpen ? 'chevron-up' : 'chevron-down'} size={26} color={C.text} />
        </Pressable>
        <Text style={styles.meta}>
          Готовые решения для разных потребностей. Выберите и настройте под себя.
        </Text>

        {templatesOpen &&
          templates.map((t) => {
            const open = previewOf === t.theme;
            return (
              <Card key={t.theme} style={styles.templateCard}>
                <View style={styles.tag}>
                  <Ionicons name={t.icon} size={16} color={C.green} />
                  <Text style={styles.tagText}>{t.tag}</Text>
                </View>
                <Text style={styles.cardTitle}>{t.title}</Text>
                <Text style={styles.body}>{t.subtitle}</Text>
                {t.features.map((f) => (
                  <View key={f} style={styles.feature}>
                    <Ionicons name="checkmark" size={18} color={C.green} />
                    <Text style={styles.featureText}>{f}</Text>
                  </View>
                ))}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  onPress={() => setPreviewOf(open ? null : t.theme)}
                  style={styles.previewToggle}>
                  <Ionicons name="eye-outline" size={20} color={C.green} />
                  <Text style={styles.previewToggleText}>
                    {open ? 'Скрыть превью' : 'Показать превью'}
                  </Text>
                </Pressable>
                {open && <Preview config={templateConfig(t.theme)} />}
                <Button
                  label="Выбрать шаблон"
                  icon="arrow-forward"
                  variant="secondary"
                  accessibilityHint={`Применит шаблон «${t.title}»`}
                  onPress={() => apply(templateConfig(t.theme))}
                />
              </Card>
            );
          })}
      </Stagger>
    </ScrollView>
  );
}

const useStyles = makeStyles((C) =>
  StyleSheet.create({
    content: { padding: 16, gap: 14, paddingBottom: 32 },
    savedCard: { gap: 10 },
    gap: { gap: 10 },
    error: {
      flexDirection: 'row',
      gap: 8,
      alignItems: 'flex-start',
      backgroundColor: C.dangerSoft,
      borderRadius: 12,
      padding: 12,
    },
    errorText: { flex: 1, fontSize: 15, lineHeight: 21, color: C.danger },
    savedHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    cardTitle: { fontSize: 20, fontWeight: '700', color: C.text, flexShrink: 1 },
    activeBadge: {
      backgroundColor: C.greenSoft,
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    activeText: { fontSize: 13, fontWeight: '600', color: C.green },
    meta: { fontSize: 15, color: C.muted, lineHeight: 21 },
    body: { fontSize: 16, color: C.text, lineHeight: 23 },
    // При крупном системном шрифте кнопки встают друг под друга, а не ломают слова.
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    actionButton: { flexGrow: 1, flexShrink: 0 },
    disclosure: {
      minHeight: 56,
      marginTop: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    templateCard: { gap: 10 },
    tag: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: C.greenSoft,
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 4,
    },
    tagText: { fontSize: 13, fontWeight: '600', color: C.green },
    feature: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    featureText: { fontSize: 15, color: C.text },
    previewToggle: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8 },
    previewToggleText: { fontSize: 16, fontWeight: '600', color: C.green },
    preview: {
      gap: 8,
      padding: 10,
      borderRadius: 14,
      backgroundColor: C.dark ? '#161b18' : '#e9eeeb',
    },
    previewWidget: { borderRadius: 12, borderWidth: 1, padding: 12 },
  }),
);
