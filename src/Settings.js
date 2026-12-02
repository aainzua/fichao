import React, { useState } from 'react';
import {
  NativeModules,
  PermissionsAndroid,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import {
  Button,
  Icon,
  IconButton,
  SegmentedButtons,
  Surface,
  Switch,
  Text,
  TextInput,
  TouchableRipple,
  useTheme,
} from 'react-native-paper';
import {
  capitalize,
  dateLabel,
  t,
  weekdayInitials,
  weekdays,
} from './i18n';

export default function Settings({
  state,
  run,
  busy,
  message,
  themeMode,
  setThemeMode,
  selectCompany,
  logout,
}) {
  const { colors } = useTheme();
  const { data } = state;
  const [enabled, setEnabled] = useState(!!data.enabled);
  const [zone, setZone] = useState(state.zone);
  const [pause, setPause] = useState(data.pause || '');
  const [rules, setRules] = useState(data.rules || []);
  const [day, setDay] = useState(1);
  const [type, setType] = useState('weekday');
  const [date, setDate] = useState(state.today);
  const [at, setAt] = useState('08:00');
  const [mode, setMode] = useState('notify');
  const [action, setAction] = useState('in');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateInfo, setUpdateInfo] = useState(null);

  const companyName = state.companies.find((c) => c.id === state.company)?.name;

  async function checkUpdates() {
    if (checkingUpdate || installingUpdate) return;
    setCheckingUpdate(true);
    try {
      const info = JSON.parse(await NativeModules.Attendance.checkUpdate());
      setUpdateInfo(info);
      if (!info.available) message('upToDate');
    } catch (error) {
      message(error.code || 'service');
    } finally {
      setCheckingUpdate(false);
    }
  }

  async function installUpdate() {
    if (!updateInfo?.assetUrl || installingUpdate) return;
    setInstallingUpdate(true);
    try {
      const result = await NativeModules.Attendance.installUpdate(
        updateInfo.assetUrl,
        updateInfo.sha256 || '',
      );
      if (result === 'permission') message('installPermission');
    } catch (error) {
      message(error.code || 'service');
    } finally {
      setInstallingUpdate(false);
    }
  }

  function add() {
    if (
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(at) ||
      (type === 'exception' && !/^\d{4}-\d{2}-\d{2}$/.test(date))
    ) {
      message('invalid');
      return;
    }
    const rule = {
      at,
      mode,
      action,
      ...(type === 'weekday' ? { day } : { date }),
    };
    setRules([...rules, rule]);
    message('savedRule');
  }

  async function save() {
    if (enabled && Platform.Version >= 33) {
      const result = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
      if (result !== 'granted') {
        message('noticePermission');
        return;
      }
    }
    if (await run('configure', { zone, pause, enabled, rules }))
      message('saved');
  }

  const ruleIcon = (m) =>
    m === 'auto'
      ? 'robot-outline'
      : m === 'notify'
        ? 'bell-ring-outline'
        : 'bell-off-outline';

  return (
    <>
      {/* Master Automation Switch Banner (Android 15 style) */}
      <Surface
        elevation={0}
        style={[
          styles.masterBanner,
          {
            backgroundColor: enabled
              ? colors.primaryContainer
              : colors.surfaceContainerHigh,
          },
        ]}
      >
        <View style={styles.flexText}>
          <Text
            variant="titleMedium"
            style={{
              color: enabled ? colors.onPrimaryContainer : colors.onSurface,
              fontWeight: '700',
            }}
          >
            {t(enabled ? 'enabled' : 'scheduleOff')}
          </Text>
          <Text
            variant="bodySmall"
            style={{
              color: enabled
                ? colors.onPrimaryContainer
                : colors.onSurfaceVariant,
              opacity: 0.9,
            }}
          >
            {t('settingsHelp')}
          </Text>
        </View>
        <Switch value={enabled} onValueChange={setEnabled} />
      </Surface>

      {enabled && !state.exact && (
        <Surface
          elevation={0}
          style={[
            styles.warningBanner,
            { backgroundColor: colors.warningContainer },
          ]}
        >
          <Icon
            source="alert-circle-outline"
            size={20}
            color={colors.warning}
          />
          <Text
            variant="bodySmall"
            style={{ flex: 1, color: colors.onWarningContainer }}
          >
            {t('permission')}
          </Text>
          <Button
            mode="contained-tonal"
            compact
            buttonColor={colors.surfaceContainerLowest}
            textColor={colors.onWarningContainer}
            onPress={() => run('exact')}
          >
            {t('select')}
          </Button>
        </Surface>
      )}

      {/* Active Rules List */}
      <View style={styles.sectionHeader}>
        <Text
          variant="titleSmall"
          style={{ color: colors.primary, fontWeight: '700' }}
        >
          {t('activeRules')}
        </Text>
        <Text variant="labelMedium" style={{ color: colors.onSurfaceVariant }}>
          {rules.length}
        </Text>
      </View>

      {rules.length === 0 ? (
        <Surface
          elevation={0}
          style={[
            styles.emptyRulesCard,
            { backgroundColor: colors.surfaceContainerLow },
          ]}
        >
          <Icon
            source="calendar-clock-outline"
            size={24}
            color={colors.onSurfaceVariant}
          />
          <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
            {t('noRules')}
          </Text>
        </Surface>
      ) : (
        <View style={styles.ruleList}>
          {rules.map((r, i) => {
            const isEntry = r.action === 'in';
            return (
              <Surface
                key={`${r.date || r.day}-${r.at}-${r.action}-${i}`}
                elevation={0}
                style={[
                  styles.ruleCard,
                  { backgroundColor: colors.surfaceContainerLow },
                ]}
              >
                <View
                  style={[
                    styles.ruleIconBadge,
                    {
                      backgroundColor:
                        r.mode === 'off'
                          ? colors.surfaceContainerHigh
                          : isEntry
                            ? colors.entryContainer
                            : colors.exitContainer,
                    },
                  ]}
                >
                  <Icon
                    source={ruleIcon(r.mode)}
                    size={20}
                    color={
                      r.mode === 'off'
                        ? colors.onSurfaceVariant
                        : isEntry
                          ? colors.entry
                          : colors.exit
                    }
                  />
                </View>
                <View style={styles.flexText}>
                  <Text
                    variant="titleMedium"
                    style={{ color: colors.onSurface, fontWeight: '700' }}
                  >
                    {r.at}{' '}
                    <Text
                      variant="bodyMedium"
                      style={{
                        color: colors.onSurfaceVariant,
                        fontWeight: '500',
                      }}
                    >
                      ·{' '}
                      {r.date
                        ? dateLabel(r.date)
                        : capitalize(weekdays[r.day - 1])}
                    </Text>
                  </Text>
                  <Text
                    variant="bodySmall"
                    style={{ color: colors.onSurfaceVariant }}
                  >
                    {t(r.action)} · {t(r.mode)}
                  </Text>
                </View>
                <IconButton
                  icon="delete-outline"
                  size={20}
                  iconColor={colors.onSurfaceVariant}
                  accessibilityLabel={t('delete')}
                  onPress={() => setRules(rules.filter((_, idx) => idx !== i))}
                />
              </Surface>
            );
          })}
        </View>
      )}

      {/* Add Rule Builder Card */}
      <Surface
        elevation={0}
        style={[
          styles.sectionCard,
          { backgroundColor: colors.surfaceContainerLow },
        ]}
      >
        <Text
          variant="titleMedium"
          style={{ color: colors.onSurface, fontWeight: '700' }}
        >
          {t('add')}
        </Text>

        <SegmentedButtons
          value={type}
          onValueChange={setType}
          density="small"
          buttons={[
            { value: 'weekday', label: t('weekday') },
            { value: 'exception', label: t('exception') },
          ]}
        />

        {type === 'weekday' ? (
          <View style={styles.weekdayPickerRow}>
            {weekdayInitials.map((initial, idx) => {
              const id = idx + 1;
              const selected = day === id;
              return (
                <TouchableRipple
                  key={id}
                  accessibilityRole="button"
                  accessibilityLabel={weekdays[idx]}
                  accessibilityState={{ selected }}
                  borderless
                  onPress={() => setDay(id)}
                  style={[
                    styles.weekdayCircle,
                    {
                      backgroundColor: selected
                        ? colors.primary
                        : colors.surfaceContainerHigh,
                    },
                  ]}
                >
                  <Text
                    variant="labelLarge"
                    style={{
                      color: selected
                        ? colors.onPrimary
                        : colors.onSurfaceVariant,
                      fontWeight: '700',
                    }}
                  >
                    {initial}
                  </Text>
                </TouchableRipple>
              );
            })}
          </View>
        ) : (
          <View style={styles.exceptionWrap}>
            <Text
              variant="bodySmall"
              style={{ color: colors.onSurfaceVariant }}
            >
              {t('replace')}
            </Text>
            <TextInput
              mode="outlined"
              label={t('date')}
              value={date}
              onChangeText={setDate}
              left={<TextInput.Icon icon="calendar-today" />}
              outlineStyle={styles.inputOutline}
            />
          </View>
        )}

        <TextInput
          mode="outlined"
          label={t('time')}
          value={at}
          onChangeText={setAt}
          left={<TextInput.Icon icon="clock-outline" />}
          outlineStyle={styles.inputOutline}
        />

        <View style={styles.fieldGroup}>
          <Text
            variant="labelMedium"
            style={{ color: colors.onSurfaceVariant, fontWeight: '600' }}
          >
            {t('actionLabel')}
          </Text>
          <SegmentedButtons
            value={action}
            onValueChange={setAction}
            density="small"
            buttons={[
              { value: 'in', label: t('in'), icon: 'login' },
              { value: 'out', label: t('out'), icon: 'logout' },
            ]}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text
            variant="labelMedium"
            style={{ color: colors.onSurfaceVariant, fontWeight: '600' }}
          >
            {t('modeLabel')}
          </Text>
          <SegmentedButtons
            value={mode}
            onValueChange={setMode}
            density="small"
            buttons={[
              { value: 'notify', label: t('notify') },
              { value: 'auto', label: t('auto') },
              { value: 'off', label: t('off') },
            ]}
          />
        </View>

        <Button
          mode="contained-tonal"
          icon="plus"
          onPress={add}
          style={styles.tonalButton}
        >
          {t('add')}
        </Button>
      </Surface>

      {/* Appearance Card */}
      <Surface
        elevation={0}
        style={[
          styles.sectionCard,
          { backgroundColor: colors.surfaceContainerLow },
        ]}
      >
        <Text
          variant="titleSmall"
          style={{ color: colors.primary, fontWeight: '700' }}
        >
          {t('appearance')}
        </Text>
        <SegmentedButtons
          value={themeMode || 'system'}
          onValueChange={setThemeMode}
          density="small"
          buttons={[
            { value: 'system', label: t('themeSystem') },
            { value: 'light', label: t('themeLight') },
            { value: 'dark', label: t('themeDark') },
            { value: 'oled', label: t('themeOled') },
          ]}
        />
      </Surface>

      {/* Preferences Card */}
      <Surface
        elevation={0}
        style={[
          styles.sectionCard,
          { backgroundColor: colors.surfaceContainerLow },
        ]}
      >
        <Text
          variant="titleSmall"
          style={{ color: colors.primary, fontWeight: '700' }}
        >
          {t('configSection')}
        </Text>
        <TextInput
          mode="outlined"
          label={t('zone')}
          value={zone}
          onChangeText={setZone}
          autoCapitalize="none"
          left={<TextInput.Icon icon="earth" />}
          outlineStyle={styles.inputOutline}
        />
        <TextInput
          mode="outlined"
          label={t('pause')}
          placeholder="AAAA-MM-DD"
          value={pause}
          onChangeText={setPause}
          left={<TextInput.Icon icon="calendar-remove-outline" />}
          outlineStyle={styles.inputOutline}
        />
      </Surface>

      {/* Primary Save CTA */}
      <Button
        mode="contained"
        icon="check"
        disabled={busy}
        loading={busy}
        onPress={save}
        contentStyle={styles.saveContent}
        style={styles.saveButton}
        labelStyle={styles.saveLabel}
      >
        {t('save')}
      </Button>

      {/* Account Card */}
      <Surface
        elevation={0}
        style={[
          styles.sectionCard,
          { backgroundColor: colors.surfaceContainerLow },
        ]}
      >
        <View style={styles.accountRow}>
          <View
            style={[
              styles.ruleIconBadge,
              { backgroundColor: colors.surfaceContainerHigh },
            ]}
          >
            <Icon source="domain" size={20} color={colors.onSurfaceVariant} />
          </View>
          <View style={styles.flexText}>
            <Text
              variant="labelMedium"
              style={{ color: colors.onSurfaceVariant }}
            >
              {t('company')}
            </Text>
            <Text
              variant="titleSmall"
              style={{ color: colors.onSurface, fontWeight: '700' }}
            >
              {companyName}
            </Text>
          </View>
        </View>
        <View style={styles.accountActions}>
          {state.companies.length > 1 && (
            <Button
              mode="outlined"
              icon="swap-horizontal"
              onPress={selectCompany}
              style={styles.accountBtn}
            >
              {t('change')}
            </Button>
          )}
          <Button
            mode="text"
            icon="logout"
            textColor={colors.error}
            onPress={logout}
            style={styles.accountBtn}
          >
            {t('signout')}
          </Button>
        </View>
      </Surface>

      {/* Updates Card (GitHub Releases) */}
      <Surface
        elevation={0}
        style={[
          styles.sectionCard,
          { backgroundColor: colors.surfaceContainerLow },
        ]}
      >
        <View style={styles.accountRow}>
          <View
            style={[
              styles.ruleIconBadge,
              {
                backgroundColor: updateInfo?.available
                  ? colors.primaryContainer
                  : colors.surfaceContainerHigh,
              },
            ]}
          >
            <Icon
              source={
                updateInfo?.available ? 'download-circle-outline' : 'update'
              }
              size={20}
              color={
                updateInfo?.available
                  ? colors.onPrimaryContainer
                  : colors.onSurfaceVariant
              }
            />
          </View>
          <View style={styles.flexText}>
            <Text
              variant="labelMedium"
              style={{ color: colors.onSurfaceVariant }}
            >
              {t('updatesSection')}
            </Text>
            <Text
              variant="titleSmall"
              style={{ color: colors.onSurface, fontWeight: '700' }}
            >
              Fichao v{state.version || '1.0.0'}
            </Text>
          </View>
          <Button
            mode="contained-tonal"
            compact
            loading={checkingUpdate}
            disabled={checkingUpdate || installingUpdate}
            onPress={checkUpdates}
            style={styles.accountBtn}
          >
            {t('checkUpdates')}
          </Button>
        </View>

        {updateInfo?.available && (
          <View
            style={[
              styles.updateBanner,
              { backgroundColor: colors.primaryContainer },
            ]}
          >
            <Text
              variant="titleSmall"
              style={{ color: colors.onPrimaryContainer, fontWeight: '700' }}
            >
              {t('updateAvailable')} · v{updateInfo.latest}
            </Text>
            {!!updateInfo.notes && (
              <Text
                variant="bodySmall"
                numberOfLines={4}
                style={{ color: colors.onPrimaryContainer, opacity: 0.9 }}
              >
                {updateInfo.notes}
              </Text>
            )}
            <Button
              mode="contained"
              icon="download"
              loading={installingUpdate}
              disabled={installingUpdate}
              onPress={installUpdate}
              style={styles.tonalButton}
            >
              {installingUpdate ? t('downloading') : t('installUpdate')}
            </Button>
          </View>
        )}
      </Surface>
    </>
  );
}

const styles = StyleSheet.create({
  masterBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderRadius: 26,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 18,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingTop: 4,
  },
  emptyRulesCard: {
    borderRadius: 20,
    paddingVertical: 20,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  ruleList: {
    gap: 10,
  },
  ruleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 4,
    borderRadius: 20,
  },
  ruleIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexText: {
    flex: 1,
    gap: 2,
  },
  sectionCard: {
    borderRadius: 24,
    padding: 16,
    gap: 14,
  },
  weekdayPickerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  weekdayCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exceptionWrap: {
    gap: 10,
  },
  fieldGroup: {
    gap: 6,
  },
  inputOutline: {
    borderRadius: 14,
  },
  tonalButton: {
    borderRadius: 16,
  },
  saveButton: {
    borderRadius: 18,
  },
  saveContent: {
    height: 52,
  },
  saveLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  accountActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 8,
  },
  accountBtn: {
    borderRadius: 14,
  },
  updateBanner: {
    borderRadius: 18,
    padding: 14,
    gap: 10,
  },
});
