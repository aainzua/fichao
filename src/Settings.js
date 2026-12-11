import React, { useEffect, useRef, useState } from 'react';
import {
  AppState,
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
import { capitalize, dateLabel, t, weekdayInitials, weekdays } from './i18n';

import { buildSchedule } from './schedules';

const permissionSteps = ['notifications', 'exact', 'battery'];

// Resolves once the user comes back from a system permission screen. If no
// screen opened, it gives up after a moment instead of waiting forever.
function returnToApp() {
  return new Promise((resolve) => {
    let left = false;
    const done = () => {
      clearTimeout(timer);
      sub.remove();
      resolve();
    };
    const timer = setTimeout(() => !left && done(), 3000);
    const sub = AppState.addEventListener('change', (status) => {
      if (status !== 'active') left = true;
      else if (left) done();
    });
  });
}

function Preference({ label, initial, icon, onSave, ...props }) {
  const [value, setValue] = useState(initial);
  const [failed, setFailed] = useState(false);
  const dirty = useRef(false);
  const latest = useRef(initial);
  const save = useRef(onSave);
  save.current = onSave;
  useEffect(() => {
    if (!dirty.current) {
      latest.current = initial;
      setValue(initial);
    }
  }, [initial]);

  async function commit() {
    if (!dirty.current) return;
    dirty.current = false;
    const submitted = latest.current;
    const saved = await save.current(submitted.trim());
    if (submitted !== latest.current) return;
    setFailed(!saved);
    dirty.current = !saved;
    if (saved) setValue(submitted.trim());
  }

  useEffect(
    () => () => {
      if (dirty.current) commit();
    },
    [],
  );
  return (
    <View>
      <TextInput
        {...props}
        mode="outlined"
        label={label}
        value={value}
        error={failed}
        left={<TextInput.Icon icon={icon} />}
        outlineStyle={styles.inputOutline}
        onChangeText={(text) => {
          dirty.current = true;
          latest.current = text;
          setValue(text);
          setFailed(false);
        }}
        onEndEditing={commit}
      />
      {failed && <Button onPress={commit}>{t('retry')}</Button>}
    </View>
  );
}

export default function Settings({
  state,
  run,
  configure,
  busy,
  message,
  themeMode,
  setThemeMode,
  selectCompany,
  logout,
}) {
  const { colors } = useTheme();
  const { data } = state;
  const rules = data.rules || [];
  const [days, setDays] = useState([1, 2, 3, 4, 5]);
  const [pattern, setType] = useState('weekday');
  const [date, setDate] = useState(state.today);
  const [entry, setEntry] = useState('');
  const [exit, setExit] = useState('');
  const [mode, setMode] = useState('notify');
  const type = mode === 'off' ? 'exception' : pattern;
  const [expanded, setExpanded] = useState(false);
  const saving = useRef(false);
  const [pending, setPending] = useState(false);
  const modeActive = (value) =>
    !!state.permitted &&
    !!data.enabled &&
    (data[value + 'Enabled'] ?? rules.some((rule) => rule.mode === value));
  const active = modeActive(mode);
  // Alerts and auto punches are only configurable once their switch is on,
  // which in turn requires every background permission.
  const locked = pending || (mode !== 'off' && !active);
  const visibleRules = rules
    .filter((rule) => rule.mode === mode)
    .sort(
      (a, b) =>
        (a.day || 8) - (b.day || 8) ||
        (a.date || '').localeCompare(b.date || '') ||
        a.at.localeCompare(b.at) ||
        a.action.localeCompare(b.action),
    );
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

  // Walks the user through every permission background punches need and
  // reports whether all of them ended up granted.
  async function grant() {
    const permissions = async () =>
      JSON.parse(await NativeModules.Attendance.run('state', '{}'))
        .permissions;
    for (const step of permissionSteps) {
      if ((await permissions())[step]) continue;
      if (step === 'notifications' && Platform.Version >= 33) {
        await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        );
        if ((await permissions())[step]) continue;
      }
      const back = returnToApp();
      await NativeModules.Attendance.run(step, '{}');
      await back;
      if (!(await permissions())[step]) {
        message(step + 'Permission');
        return false;
      }
    }
    return true;
  }

  async function persist(patch, enableMode) {
    if (saving.current) return;
    saving.current = true;
    setPending(true);
    try {
      // Without every permission the switch and its settings stay off.
      if (enableMode && !(await grant())) return;
      if (await configure(patch)) {
        if (patch.rules && patch.rules.length > rules.length) {
          setEntry('');
          setExit('');
        }
      }
    } catch (error) {
      message(error.code || 'service');
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  function add() {
    const result = buildSchedule(rules, {
      mode,
      type,
      days,
      date,
      entry,
      exit,
    });
    if (result.error) {
      message(result.error);
      return;
    }
    persist({ rules: result.rules }, false);
  }

  const ruleIcon = (m) =>
    m === 'auto'
      ? 'robot-outline'
      : m === 'notify'
        ? 'bell-ring-outline'
        : 'bell-off-outline';

  return (
    <>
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
          {t('rules')}
        </Text>
        <SegmentedButtons
          value={mode}
          onValueChange={(value) => {
            setMode(value);
            setExpanded(false);
          }}
          density="small"
          buttons={['notify', 'auto', 'off'].map((value) => ({
            value,
            label: t(value + 'Tab'),
            disabled: pending,
          }))}
        />

        {mode !== 'off' && (
          <View style={styles.accountRow}>
            <View style={styles.flexText}>
              <Text variant="titleSmall">
                {t(mode + (active ? 'On' : 'Off'))}
              </Text>
              <Text
                variant="bodySmall"
                style={{ color: colors.onSurfaceVariant }}
              >
                {t(
                  !active
                    ? 'lockedHint'
                    : mode === 'auto'
                      ? 'autoHint'
                      : 'notifyHint',
                )}
              </Text>
            </View>
            <Switch
              value={active}
              disabled={pending || busy}
              accessibilityLabel={t(mode + 'Tab')}
              onValueChange={(value) =>
                persist({ [mode + 'Enabled']: value }, value)
              }
            />
          </View>
        )}

        {mode !== 'auto' && modeActive('auto') && (
          <Text variant="bodySmall">{t('autoOn')}</Text>
        )}
        {mode !== 'off' && (
          <SegmentedButtons
            value={type}
            onValueChange={setType}
            density="small"
            buttons={[
              { value: 'weekday', label: t('weekday'), disabled: locked },
              { value: 'exception', label: t('exception'), disabled: locked },
            ]}
          />
        )}

        {type === 'weekday' ? (
          <View style={styles.fieldGroup}>
            <Button
              compact
              disabled={locked}
              onPress={() => setDays([1, 2, 3, 4, 5])}
              style={{ alignSelf: 'flex-start' }}
            >
              {t('weekdaysShortcut')}
            </Button>
            <View style={styles.weekdayPickerRow}>
              {weekdayInitials.map((initial, idx) => {
                const id = idx + 1;
                const selected = days.includes(id);
                return (
                  <TouchableRipple
                    key={id}
                    accessibilityRole="button"
                    accessibilityLabel={weekdays[idx]}
                    accessibilityState={{ selected }}
                    disabled={locked}
                    borderless
                    onPress={() =>
                      setDays((current) =>
                        current.includes(id)
                          ? current.filter((d) => d !== id)
                          : [...current, id],
                      )
                    }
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
          </View>
        ) : (
          <View style={styles.exceptionWrap}>
            <Text
              variant="bodySmall"
              style={{ color: colors.onSurfaceVariant }}
            >
              {t(mode === 'off' ? 'wholeDayHint' : 'replace')}
            </Text>
            <TextInput
              mode="outlined"
              label={t('date')}
              editable={!locked}
              autoCorrect={false}
              value={date}
              onChangeText={setDate}
              left={<TextInput.Icon icon="calendar-today" />}
              outlineStyle={styles.inputOutline}
            />
          </View>
        )}

        {mode !== 'off' && (
          <>
            <Text
              variant="bodySmall"
              style={{ color: colors.onSurfaceVariant }}
            >
              {t('scheduleHint')}
            </Text>
            <View style={styles.timeRow}>
              <TextInput
                mode="outlined"
                label={t('in')}
                placeholder="08:00"
                value={entry}
                editable={!locked}
                onChangeText={setEntry}
                style={styles.flexText}
                outlineStyle={styles.inputOutline}
              />
              <TextInput
                mode="outlined"
                label={t('out')}
                placeholder="17:00"
                value={exit}
                editable={!locked}
                onChangeText={setExit}
                style={styles.flexText}
                outlineStyle={styles.inputOutline}
              />
            </View>
          </>
        )}

        <Button
          mode="contained-tonal"
          icon="plus"
          disabled={
            locked ||
            busy ||
            (mode !== 'off' && !entry.trim() && !exit.trim()) ||
            (type === 'weekday' && !days.length)
          }
          onPress={add}
          style={styles.tonalButton}
        >
          {t('add')}
        </Button>
      </Surface>

      {/* Active Rules List */}
      <View style={styles.sectionHeader}>
        <Text
          variant="titleSmall"
          style={{ color: colors.primary, fontWeight: '700' }}
        >
          {t(mode + 'List')}
        </Text>
        <Text variant="labelMedium" style={{ color: colors.onSurfaceVariant }}>
          {visibleRules.length}
        </Text>
      </View>

      {visibleRules.length === 0 ? (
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
          {(expanded ? visibleRules : visibleRules.slice(0, 4)).map((r, i) => {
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
                    {r.allDay ? t('wholeDay') : r.at}{' '}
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
                    {r.allDay ? t('off') : t(r.action) + ' · ' + t(r.mode)}
                  </Text>
                </View>
                <IconButton
                  icon="delete-outline"
                  size={20}
                  iconColor={colors.onSurfaceVariant}
                  accessibilityLabel={t('delete')}
                  disabled={pending || busy}
                  onPress={() =>
                    persist({ rules: rules.filter((rule) => rule !== r) })
                  }
                />
              </Surface>
            );
          })}
          {visibleRules.length > 4 && (
            <Button onPress={() => setExpanded(!expanded)}>
              {expanded
                ? t('showLess')
                : t('showAll') + ' (' + visibleRules.length + ')'}
            </Button>
          )}
        </View>
      )}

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
        <Preference
          label={t('zone')}
          icon="earth"
          initial={state.zone}
          autoCapitalize="none"
          onSave={(zone) => configure({ zone })}
        />
        <Preference
          label={t('pause')}
          icon="calendar-remove-outline"
          initial={data.pause || ''}
          placeholder="AAAA-MM-DD"
          onSave={(pause) => configure({ pause })}
        />
      </Surface>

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
  timeRow: {
    flexDirection: 'row',
    gap: 12,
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
    flexWrap: 'wrap',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  weekdayCircle: {
    flexGrow: 1,
    minWidth: 30,
    height: 42,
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
