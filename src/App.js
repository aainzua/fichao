import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  DeviceEventEmitter,
  NativeModules,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  useColorScheme,
  View,
} from 'react-native';
import {
  ActivityIndicator,
  Button,
  Icon,
  IconButton,
  PaperProvider,
  Snackbar,
  Surface,
  Text,
  TextInput,
  TouchableRipple,
  useTheme,
} from 'react-native-paper';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Settings from './Settings';
import CalendarScreen from './CalendarScreen';
import { summarize } from './calendar';
import {
  capitalize,
  dateLabel,
  formatDuration,
  locale,
  localStamp,
  t,
} from './i18n';
import { darkTheme, lightTheme, oledTheme } from './theme';

const bridge = async (command, args = {}) =>
  JSON.parse(await NativeModules.Attendance.run(command, JSON.stringify(args)));

const tabs = [
  ['home', 'clock', 'clock-outline'],
  ['calendar', 'calendar-month', 'calendar-month-outline'],
  ['settings', 'tune-variant', 'tune-variant'],
];

function Login({ run, busy, hasKey }) {
  const { colors } = useTheme();
  const [nif, setNif] = useState('');
  const [pin, setPin] = useState('');
  const [key, setKey] = useState('');

  return (
    <View style={styles.loginContainer}>
      <View
        style={[
          styles.brandEmblem,
          { backgroundColor: colors.primaryContainer },
        ]}
      >
        <Icon
          source="clock-check-outline"
          size={36}
          color={colors.onPrimaryContainer}
        />
      </View>
      <Text
        variant="headlineMedium"
        style={[styles.loginTitle, { color: colors.onSurface }]}
      >
        {t('welcome')}
      </Text>
      <Text
        variant="bodyMedium"
        style={[styles.loginSubtitle, { color: colors.onSurfaceVariant }]}
      >
        {t('loginSubtitle')}
      </Text>

      <Surface
        elevation={0}
        style={[
          styles.sectionCard,
          { backgroundColor: colors.surfaceContainerLow, width: '100%' },
        ]}
      >
        <TextInput
          mode="outlined"
          autoCapitalize="characters"
          label={t('nif')}
          value={nif}
          onChangeText={setNif}
          left={<TextInput.Icon icon="card-account-details-outline" />}
          outlineStyle={styles.inputOutline}
        />
        <TextInput
          mode="outlined"
          secureTextEntry
          label={t('pin')}
          value={pin}
          onChangeText={setPin}
          left={<TextInput.Icon icon="lock-outline" />}
          outlineStyle={styles.inputOutline}
        />
        {!hasKey && (
          <TextInput
            mode="outlined"
            autoCapitalize="none"
            secureTextEntry
            label={t('key')}
            value={key}
            onChangeText={setKey}
            left={<TextInput.Icon icon="key-variant" />}
            outlineStyle={styles.inputOutline}
          />
        )}
        <Button
          mode="contained"
          loading={busy}
          disabled={busy || !nif || !pin || (!hasKey && !key)}
          onPress={() => run('login', { nif, pin, key })}
          contentStyle={styles.ctaContent}
          style={styles.ctaButton}
          labelStyle={styles.ctaLabel}
        >
          {t('login')}
        </Button>
      </Surface>
    </View>
  );
}

function Home({ state, run, busy, review }) {
  const { colors } = useTheme();
  const { data } = state;
  const queue = data.queue || [];
  const history = data.history || [];

  const last = useMemo(
    () =>
      [queue[queue.length - 1], history[history.length - 1]]
        .filter(Boolean)
        .sort((a, b) => a.time.localeCompare(b.time))
        .pop(),
    [queue, history],
  );

  const todayDetail = useMemo(
    () => summarize(history, state.zone).get(state.today),
    [history, state.zone, state.today],
  );

  const inside = last?.action === 'in';
  const next = data.enabled && state.permitted && data.next;

  const formatEvent = (ms) =>
    new Intl.DateTimeFormat(locale, {
      timeZone: state.zone,
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));

  const formatShortTime = (ms) =>
    new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));

  const statusBg = inside ? colors.entryContainer : colors.surfaceContainerLow;
  const statusFg = inside ? colors.onEntryContainer : colors.onSurface;
  const statusDot = inside ? colors.entry : colors.outline;
  const todayLabel = capitalize(
    dateLabel(state.today, { weekday: 'long', day: 'numeric', month: 'long' }),
  );

  return (
    <>
      {/* Hero Status Card */}
      <Surface
        elevation={0}
        style={[
          styles.heroCard,
          {
            backgroundColor: statusBg,
            borderColor: inside ? 'transparent' : colors.outlineVariant,
            borderWidth: inside ? 0 : StyleSheet.hairlineWidth,
          },
        ]}
      >
        <View style={styles.heroHeaderRow}>
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: inside
                  ? colors.surfaceContainerLowest
                  : colors.surfaceContainerHigh,
              },
            ]}
          >
            <View
              style={[styles.statusDot, { backgroundColor: statusDot }]}
            />
            <Text
              variant="labelLarge"
              style={{
                color: inside ? colors.entry : colors.onSurfaceVariant,
                fontWeight: '700',
              }}
            >
              {t(inside ? 'working' : 'resting')}
            </Text>
          </View>
          <Text
            variant="labelMedium"
            style={{ color: inside ? statusFg : colors.onSurfaceVariant }}
          >
            {todayLabel}
          </Text>
        </View>

        <View style={styles.heroMetricBlock}>
          <Text
            variant="displaySmall"
            style={[styles.heroDuration, { color: statusFg }]}
          >
            {formatDuration(todayDetail?.minutes || 0)}
          </Text>
          <Text
            variant="bodyMedium"
            style={{
              color: inside ? statusFg : colors.onSurfaceVariant,
              opacity: 0.85,
            }}
          >
            {inside && last
              ? `${t('since')} ${last.time.slice(11, 16)}`
              : last
                ? `${t('last')} · ${t(last.action)} · ${localStamp(last.time)}`
                : t('todayTotal')}
          </Text>
        </View>

        <Button
          mode="contained"
          onLayout={() => {
            if (!busy) NativeModules.Attendance.ready();
          }}
          buttonColor={inside ? colors.exit : colors.primary}
          textColor={colors.onPrimary}
          contentStyle={styles.heroActionContent}
          style={styles.heroActionButton}
          labelStyle={styles.heroActionLabel}
          icon={inside ? 'logout' : 'login'}
          loading={busy}
          disabled={busy}
          onPress={() => run('punch', { action: inside ? 'out' : 'in' })}
        >
          {t(inside ? 'clockOut' : 'clockIn')}
        </Button>
      </Surface>

      {/* Missed punch alert */}
      {data.missed && (
        <Surface
          elevation={0}
          style={[
            styles.bannerCard,
            { backgroundColor: colors.warningContainer },
          ]}
        >
          <View
            style={[
              styles.iconBadge,
              { backgroundColor: colors.surfaceContainerLowest },
            ]}
          >
            <Icon
              source="alert-circle-outline"
              size={22}
              color={colors.warning}
            />
          </View>
          <View style={styles.flexText}>
            <Text
              variant="titleSmall"
              style={{ color: colors.onWarningContainer, fontWeight: '700' }}
            >
              {t('missed')}
            </Text>
            <Text
              variant="bodySmall"
              style={{ color: colors.onWarningContainer, opacity: 0.85 }}
            >
              {localStamp(data.missed.date + ' ' + data.missed.at)}
            </Text>
          </View>
          <Button
            mode="contained-tonal"
            compact
            buttonColor={colors.surfaceContainerLowest}
            textColor={colors.onWarningContainer}
            onPress={review}
          >
            {t('review')}
          </Button>
        </Surface>
      )}

      {/* Offline Queue Cards */}
      {queue.map((p, i) => (
        <Surface
          key={p.time}
          elevation={0}
          style={[
            styles.sectionCard,
            { backgroundColor: colors.errorContainer },
          ]}
        >
          <View style={styles.rowHeader}>
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: colors.surfaceContainerLowest },
              ]}
            >
              <Icon
                source="cloud-upload-outline"
                size={20}
                color={colors.error}
              />
            </View>
            <View style={styles.flexText}>
              <Text
                variant="titleSmall"
                style={{ color: colors.onErrorContainer, fontWeight: '700' }}
              >
                {t('pending')} · {t(p.action)}
              </Text>
              <Text
                variant="bodySmall"
                style={{ color: colors.onErrorContainer, opacity: 0.85 }}
              >
                {localStamp(p.time)}
              </Text>
            </View>
          </View>
          <View style={styles.inlineActions}>
            <Button
              mode="text"
              compact
              textColor={colors.onErrorContainer}
              disabled={busy}
              onPress={() =>
                Alert.alert(t('discardAsk'), localStamp(p.time), [
                  { text: t('cancel') },
                  { text: t('remove'), onPress: () => run('discard', p) },
                ])
              }
            >
              {t('remove')}
            </Button>
            {i === 0 && (
              <Button
                mode="contained"
                compact
                buttonColor={colors.error}
                textColor={colors.onError}
                disabled={busy}
                onPress={() => run('send')}
              >
                {t('send')}
              </Button>
            )}
          </View>
        </Surface>
      ))}

      {/* Next Scheduled Event Card */}
      {next && (
        <Surface
          elevation={0}
          style={[
            styles.eventCard,
            { backgroundColor: colors.surfaceContainerLow },
          ]}
        >
          <View
            style={[
              styles.iconBadge,
              { backgroundColor: colors.primaryContainer },
            ]}
          >
            <Icon
              source={
                next.mode === 'auto' ? 'robot-outline' : 'bell-ring-outline'
              }
              size={22}
              color={colors.onPrimaryContainer}
            />
          </View>
          <View style={styles.flexText}>
            <Text
              variant="labelMedium"
              style={{ color: colors.primary, fontWeight: '700' }}
            >
              {t('next')} · {t(next.action)}
            </Text>
            <Text
              variant="titleMedium"
              style={{ color: colors.onSurface, fontWeight: '700' }}
            >
              {localStamp(next.date + ' ' + next.at)}
            </Text>
            <Text
              variant="bodySmall"
              style={{ color: colors.onSurfaceVariant }}
            >
              {t(next.mode)} · {formatEvent(next.start)}
              {next.start !== next.end ? ' – ' + formatEvent(next.end) : ''}
            </Text>
          </View>
          <Button
            mode="contained-tonal"
            compact
            disabled={busy}
            onPress={() => run('skip')}
            style={styles.skipButton}
          >
            {t('skip')}
          </Button>
        </Surface>
      )}

      {/* Today's Punches Timeline */}
      {todayDetail && todayDetail.rows.length > 0 && (
        <Surface
          elevation={0}
          style={[
            styles.sectionCard,
            { backgroundColor: colors.surfaceContainerLow },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <Text
              variant="titleSmall"
              style={{ color: colors.onSurface, fontWeight: '700' }}
            >
              {t('todayPunches')}
            </Text>
            <Text
              variant="labelMedium"
              style={{ color: colors.onSurfaceVariant }}
            >
              {todayDetail.rows.length}
            </Text>
          </View>
          <View style={styles.timelineList}>
            {todayDetail.rows.map((r, i) => {
              const isEntry = r.action === 'in';
              return (
                <View key={`${r.time}-${i}`} style={styles.timelineRow}>
                  <View
                    style={[
                      styles.miniBadge,
                      {
                        backgroundColor: isEntry
                          ? colors.entryContainer
                          : colors.exitContainer,
                      },
                    ]}
                  >
                    <Icon
                      source={isEntry ? 'login' : 'logout'}
                      size={16}
                      color={isEntry ? colors.entry : colors.exit}
                    />
                  </View>
                  <Text
                    variant="bodyMedium"
                    style={{
                      flex: 1,
                      color: colors.onSurface,
                      fontWeight: '500',
                    }}
                  >
                    {t(r.action)}
                  </Text>
                  <Text
                    variant="titleSmall"
                    style={{
                      color: colors.onSurface,
                      fontWeight: '700',
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {r.time.slice(11, 16)}
                  </Text>
                </View>
              );
            })}
          </View>
        </Surface>
      )}

      {/* Sync Footer */}
      <View style={styles.syncFooter}>
        <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
          {data.updated
            ? `${t('updated')} · ${formatShortTime(data.updated)}`
            : ''}
        </Text>
        <Button
          mode="text"
          compact
          icon="refresh"
          disabled={busy}
          onPress={() => run('refresh')}
        >
          {t('sync')}
        </Button>
      </View>
    </>
  );
}

function Workspace({ themeMode, onThemeChange }) {
  const { colors, dark } = useTheme();
  const [state, setState] = useState(null);
  const [tab, setTab] = useState('home');
  const [choosing, choose] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, message] = useState('');
  const lock = useRef(false);
  const reviewDay = useRef(null);

  const applyState = useCallback(
    (s) => {
      setState(s);
      if (s?.theme) onThemeChange(s.theme);
    },
    [onThemeChange],
  );

  // The native worker applies settings patches in order, including a field
  // finishing editing while the user changes another setting.
  async function configure(patch) {
    try {
      applyState(await bridge('configure', { ...patch, company: state.company }));
      return true;
    } catch (error) {
      message(error.code || 'service');
      return false;
    }
  }

  const run = useCallback(
    async (command, args = {}) => {
      if (lock.current) return false;
      lock.current = true;
      setBusy(true);
      try {
        const s = await bridge(command, args);
        applyState(s);
        if (command === 'login' || command === 'select') {
          choose(false);
          setTab('home');
          if (s.company) applyState(await bridge('refresh'));
        }
        return true;
      } catch (error) {
        message(error.code || 'service');
        try {
          applyState(await bridge('state'));
        } catch {}
        return false;
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
    [applyState],
  );

  useEffect(() => {
    async function resume() {
      if (lock.current) return;
      try {
        const s = await bridge('resume');
        applyState(s);
        if (
          s.company &&
          !s.expired &&
          Date.now() - (s.data.updated || 0) > 60000
        )
          applyState(await bridge('refresh'));
      } catch (error) {
        message(error.code || 'service');
        if (error.code === 'auth') applyState(await bridge('state'));
      }
    }
    resume();
    const sub = AppState.addEventListener('change', (status) => {
      if (status === 'active') resume();
    });
    const events = DeviceEventEmitter.addListener('attendanceChanged', resume);
    return () => {
      sub.remove();
      events.remove();
    };
  }, [run, applyState]);

  const signed = state?.company && !state.expired && !choosing;
  const companyName = state?.companies?.find(
    (c) => c.id === state.company,
  )?.name;

  const logout = () =>
    Alert.alert(t('signout'), t('logoutAsk'), [
      { text: t('cancel') },
      { text: t('signout'), onPress: () => run('logout') },
    ]);

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: colors.surface }]}
      edges={['top', 'left', 'right']}
    >
      <StatusBar
        backgroundColor={colors.surface}
        barStyle={dark ? 'light-content' : 'dark-content'}
      />

      {/* Material 3 Top App Bar */}
      <View style={styles.topBar}>
        <View style={styles.topBarBrand}>
          <View
            style={[
              styles.topBarLogo,
              { backgroundColor: colors.primaryContainer },
            ]}
          >
            <Icon
              source="clock-check-outline"
              size={18}
              color={colors.onPrimaryContainer}
            />
          </View>
          <Text
            variant="titleLarge"
            style={[styles.topBarTitle, { color: colors.onSurface }]}
          >
            Fichao
          </Text>
        </View>
        {signed && !!companyName && (
          <View
            style={[
              styles.companyChip,
              { backgroundColor: colors.surfaceContainerHigh },
            ]}
          >
            <Icon
              source="domain"
              size={14}
              color={colors.onSurfaceVariant}
            />
            <Text
              variant="labelMedium"
              numberOfLines={1}
              style={{
                color: colors.onSurfaceVariant,
                fontWeight: '600',
                maxWidth: 150,
              }}
            >
              {companyName}
            </Text>
          </View>
        )}
      </View>

      <ScrollView
        key={String(signed) + tab}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          signed && tab !== 'settings' ? (
            <RefreshControl
              refreshing={busy}
              onRefresh={() => run('refresh')}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          ) : undefined
        }
        contentContainerStyle={styles.scrollContent}
      >
        {!state ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" />
            <Text
              variant="bodyMedium"
              style={{ color: colors.onSurfaceVariant }}
            >
              {t('loading')}
            </Text>
          </View>
        ) : state.expired || !state.companies.length ? (
          <Login run={run} busy={busy} hasKey={!!state.hasKey} />
        ) : !signed ? (
          <View style={styles.companyList}>
            <Text
              variant="headlineSmall"
              style={{ color: colors.onSurface, fontWeight: '700' }}
            >
              {t('choose')}
            </Text>
            {state.companies.map((c) => (
              <Surface
                key={c.id}
                elevation={0}
                style={[
                  styles.companyOptionSurface,
                  { backgroundColor: colors.surfaceContainerLow },
                ]}
              >
                <TouchableRipple
                  disabled={busy}
                  onPress={() => run('select', { id: c.id })}
                  style={styles.companyOptionRipple}
                >
                  <View style={styles.companyOptionRow}>
                    <View
                      style={[
                        styles.iconBadge,
                        { backgroundColor: colors.primaryContainer },
                      ]}
                    >
                      <Icon
                        source="domain"
                        size={20}
                        color={colors.onPrimaryContainer}
                      />
                    </View>
                    <Text
                      variant="titleMedium"
                      style={{
                        flex: 1,
                        color: colors.onSurface,
                        fontWeight: '600',
                      }}
                    >
                      {c.name}
                    </Text>
                    <Icon
                      source="chevron-right"
                      size={22}
                      color={colors.onSurfaceVariant}
                    />
                  </View>
                </TouchableRipple>
              </Surface>
            ))}
          </View>
        ) : tab === 'home' ? (
          <Home
            state={state}
            run={run}
            busy={busy}
            review={() => {
              reviewDay.current = state.data.missed.date;
              setTab('calendar');
              run('reviewed');
            }}
          />
        ) : tab === 'calendar' ? (
          <CalendarScreen
            initialDay={reviewDay.current}
            state={state}
            run={run}
            busy={busy}
          />
        ) : (
          <Settings
            configure={configure}
            state={state}
            run={run}
            busy={busy}
            message={message}
            themeMode={themeMode}
            setThemeMode={(value) => {
              onThemeChange(value);
              run('theme', { value });
            }}
            selectCompany={() => choose(true)}
            logout={logout}
          />
        )}
      </ScrollView>

      {/* Material 3 Navigation Bar with Active Pill Indicator */}
      {!!signed && (
        <SafeAreaView
          edges={['bottom']}
          style={{ backgroundColor: colors.surfaceContainer }}
        >
          <View
            style={[
              styles.navBar,
              {
                backgroundColor: colors.surfaceContainer,
                borderTopColor: colors.outlineVariant,
              },
            ]}
          >
            {tabs.map(([id, activeIcon, inactiveIcon]) => {
              const active = tab === id;
              return (
                <TouchableRipple
                  key={id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={styles.navItem}
                  borderless
                  onPress={() => {
                    reviewDay.current = null;
                    setTab(id);
                  }}
                >
                  <View style={styles.navItemInner}>
                    <View
                      style={[
                        styles.navPill,
                        {
                          backgroundColor: active
                            ? colors.secondaryContainer
                            : 'transparent',
                        },
                      ]}
                    >
                      <Icon
                        source={active ? activeIcon : inactiveIcon}
                        size={22}
                        color={
                          active
                            ? colors.onSecondaryContainer
                            : colors.onSurfaceVariant
                        }
                      />
                    </View>
                    <Text
                      variant="labelMedium"
                      style={{
                        color: active
                          ? colors.onSurface
                          : colors.onSurfaceVariant,
                        fontWeight: active ? '700' : '500',
                      }}
                    >
                      {t(id)}
                    </Text>
                  </View>
                </TouchableRipple>
              );
            })}
          </View>
        </SafeAreaView>
      )}

      <Snackbar
        visible={!!notice}
        onDismiss={() => message('')}
        duration={4000}
        style={styles.snackbar}
      >
        {t(notice)}
      </Snackbar>
    </SafeAreaView>
  );
}

export default function App() {
  const systemDark = useColorScheme() === 'dark';
  const [themeMode, setThemeMode] = useState('system');
  const activeTheme =
    themeMode === 'oled'
      ? oledTheme
      : themeMode === 'dark'
        ? darkTheme
        : themeMode === 'light'
          ? lightTheme
          : systemDark
            ? darkTheme
            : lightTheme;

  return (
    <SafeAreaProvider>
      <PaperProvider theme={activeTheme}>
        <Workspace themeMode={themeMode} onThemeChange={setThemeMode} />
      </PaperProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 8,
  },
  topBarBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  topBarLogo: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  companyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 28,
    gap: 14,
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    gap: 12,
  },
  loginContainer: {
    alignItems: 'center',
    paddingTop: 24,
    gap: 10,
  },
  brandEmblem: {
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  loginTitle: {
    fontWeight: '700',
    textAlign: 'center',
  },
  loginSubtitle: {
    textAlign: 'center',
    marginBottom: 12,
  },
  inputOutline: {
    borderRadius: 14,
  },
  ctaButton: {
    borderRadius: 16,
    marginTop: 4,
  },
  ctaContent: {
    height: 52,
  },
  ctaLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
  heroCard: {
    borderRadius: 28,
    padding: 20,
    gap: 18,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  heroMetricBlock: {
    gap: 4,
  },
  heroDuration: {
    fontWeight: '700',
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  heroActionButton: {
    borderRadius: 20,
  },
  heroActionContent: {
    height: 58,
  },
  heroActionLabel: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  bannerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 20,
  },
  eventCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 22,
  },
  sectionCard: {
    borderRadius: 22,
    padding: 16,
    gap: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBadge: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexText: {
    flex: 1,
    gap: 2,
  },
  skipButton: {
    borderRadius: 14,
  },
  inlineActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  timelineList: {
    gap: 10,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  syncFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  companyList: {
    gap: 12,
    paddingTop: 12,
  },
  companyOptionSurface: {
    borderRadius: 20,
    overflow: 'hidden',
  },
  companyOptionRipple: {
    padding: 14,
  },
  companyOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  navBar: {
    flexDirection: 'row',
    paddingTop: 8,
    paddingBottom: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navItemInner: {
    alignItems: 'center',
    gap: 4,
  },
  navPill: {
    width: 64,
    height: 32,
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  snackbar: {
    borderRadius: 14,
    marginBottom: 8,
  },
});
