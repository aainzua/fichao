import React, { memo, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Button,
  Dialog,
  Icon,
  IconButton,
  Portal,
  Surface,
  Text,
  TextInput,
  TouchableRipple,
  useTheme,
} from 'react-native-paper';
import {
  capitalize,
  dateLabel,
  formatDuration,
  localStamp,
  t,
  weekdayInitials,
} from './i18n';
import { monthDays, moveMonth, summarize } from './calendar';

const DayCell = memo(function DayCell({
  value,
  selected,
  isToday,
  hasData,
  incomplete,
  colors,
  onSelect,
}) {
  if (!value) return <View style={styles.cellSlot} />;

  const circleBg = selected ? colors.primary : 'transparent';
  const textColor = selected
    ? colors.onPrimary
    : isToday
      ? colors.primary
      : colors.onSurface;
  const dotColor = !hasData
    ? 'transparent'
    : selected
      ? colors.onPrimary
      : incomplete
        ? colors.warning
        : colors.primary;

  return (
    <View style={styles.cellSlot}>
      <TouchableRipple
        accessibilityRole="button"
        accessibilityLabel={dateLabel(value)}
        borderless
        onPress={() => onSelect(value)}
        style={[
          styles.dayCircle,
          {
            backgroundColor: circleBg,
            borderWidth: isToday && !selected ? 1.5 : 0,
            borderColor: colors.primary,
          },
        ]}
      >
        <View style={styles.dayCircleInner}>
          <Text
            variant="bodyMedium"
            style={{
              color: textColor,
              fontWeight: selected || isToday ? '700' : '500',
              fontVariant: ['tabular-nums'],
            }}
          >
            {Number(value.slice(-2))}
          </Text>
          <View style={[styles.dayDot, { backgroundColor: dotColor }]} />
        </View>
      </TouchableRipple>
    </View>
  );
});

export default function CalendarScreen({ state, run, busy, initialDay }) {
  const [day, setDay] = useState(initialDay || state.today);
  const [edit, setEdit] = useState(null);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const { colors } = useTheme();
  const { data } = state;

  const days = useMemo(
    () => summarize(data.history || [], state.zone),
    [data.history, state.zone],
  );

  const cells = useMemo(() => monthDays(day), [day]);
  const monthKey = day.slice(0, 7);

  const monthStats = useMemo(() => {
    let totalMinutes = 0;
    let activeDays = 0;
    for (const [k, v] of days.entries()) {
      if (k.startsWith(monthKey)) {
        activeDays += 1;
        totalMinutes += v.minutes;
      }
    }
    return { totalMinutes, activeDays };
  }, [days, monthKey]);

  const detail = days.get(day);
  const known = (data.years || []).includes(day.slice(0, 4));
  const isCurrentDay = day === state.today;

  const select = (value) => {
    setDay(value);
    setEdit(null);
  };

  async function submit() {
    if (await run('correct', { ...edit, proposed: date + ' ' + time + ':00' }))
      setEdit(null);
  }

  return (
    <>
      {/* Material 3 Calendar Surface Card */}
      <Surface
        elevation={0}
        style={[
          styles.calendarCard,
          { backgroundColor: colors.surfaceContainerLow },
        ]}
      >
        <View style={styles.monthHeader}>
          <IconButton
            icon="chevron-left"
            mode="contained-tonal"
            size={20}
            containerColor={colors.surfaceContainerHigh}
            iconColor={colors.onSurface}
            accessibilityLabel={t('prev')}
            onPress={() => select(moveMonth(day, -1))}
          />
          <View style={styles.monthTitleWrap}>
            <Text
              variant="titleLarge"
              style={{ color: colors.onSurface, fontWeight: '700' }}
            >
              {capitalize(dateLabel(day, { month: 'long', year: 'numeric' }))}
            </Text>
          </View>
          <IconButton
            icon="chevron-right"
            mode="contained-tonal"
            size={20}
            containerColor={colors.surfaceContainerHigh}
            iconColor={colors.onSurface}
            accessibilityLabel={t('following')}
            onPress={() => select(moveMonth(day, 1))}
          />
        </View>

        <View style={styles.weekdayRow}>
          {weekdayInitials.map((w) => (
            <Text
              key={w}
              variant="labelMedium"
              style={[styles.weekdayCell, { color: colors.onSurfaceVariant }]}
            >
              {w}
            </Text>
          ))}
        </View>

        <View style={styles.grid}>
          {cells.map((value, i) => {
            const info = value ? days.get(value) : null;
            return (
              <DayCell
                key={value || `empty-${i}`}
                value={value}
                selected={value === day}
                isToday={value === state.today}
                hasData={!!info}
                incomplete={!!info?.incomplete}
                colors={colors}
                onSelect={select}
              />
            );
          })}
        </View>

        {/* Monthly Summary Strip */}
        <View
          style={[
            styles.monthFooter,
            { borderTopColor: colors.outlineVariant },
          ]}
        >
          <View style={styles.monthStatsRow}>
            <Icon
              source="clock-outline"
              size={16}
              color={colors.onSurfaceVariant}
            />
            <Text
              variant="labelLarge"
              style={{ color: colors.onSurface, fontWeight: '700' }}
            >
              {formatDuration(monthStats.totalMinutes)}
            </Text>
            <Text
              variant="bodySmall"
              style={{ color: colors.onSurfaceVariant }}
            >
              · {monthStats.activeDays}{' '}
              {t(monthStats.activeDays === 1 ? 'dayWorked' : 'daysWorked')}
            </Text>
          </View>
          {!isCurrentDay && (
            <Button
              mode="text"
              compact
              onPress={() => select(state.today)}
              labelStyle={{ fontWeight: '700' }}
            >
              {t('today')}
            </Button>
          )}
        </View>
      </Surface>

      {/* Selected Day Header */}
      <View style={styles.dayHeaderRow}>
        <View style={styles.flexText}>
          <Text
            variant="titleMedium"
            style={{ color: colors.onSurface, fontWeight: '700' }}
          >
            {capitalize(
              dateLabel(day, { weekday: 'long', day: 'numeric', month: 'long' }),
            )}
          </Text>
          {detail?.incomplete && (
            <Text
              variant="labelMedium"
              style={{ color: colors.warning, fontWeight: '600' }}
            >
              {t('incomplete')}
            </Text>
          )}
        </View>
        {detail && (
          <View
            style={[
              styles.durationPill,
              {
                backgroundColor: detail.incomplete
                  ? colors.warningContainer
                  : colors.primaryContainer,
              },
            ]}
          >
            <Text
              variant="labelLarge"
              style={{
                color: detail.incomplete
                  ? colors.onWarningContainer
                  : colors.onPrimaryContainer,
                fontWeight: '700',
                fontVariant: ['tabular-nums'],
              }}
            >
              {formatDuration(detail.minutes)}
            </Text>
          </View>
        )}
      </View>

      {/* Selected Day Punch List */}
      {detail ? (
        <View style={styles.punchList}>
          {detail.rows.map((r, i) => {
            const isEntry = r.action === 'in';
            const correction = (data.corrections || []).find(
              (c) => c.time === r.time && c.action === r.action,
            );
            return (
              <Surface
                key={`${r.time}-${r.action}-${i}`}
                elevation={0}
                style={[
                  styles.punchCard,
                  { backgroundColor: colors.surfaceContainerLow },
                ]}
              >
                <TouchableRipple
                  onPress={() => {
                    setEdit(r);
                    setDate(r.time.slice(0, 10));
                    setTime(r.time.slice(11, 16));
                  }}
                  style={styles.punchRipple}
                >
                  <View style={styles.punchContent}>
                    <View style={styles.punchMainRow}>
                      <View
                        style={[
                          styles.punchIcon,
                          {
                            backgroundColor: isEntry
                              ? colors.entryContainer
                              : colors.exitContainer,
                          },
                        ]}
                      >
                        <Icon
                          source={isEntry ? 'login' : 'logout'}
                          size={20}
                          color={isEntry ? colors.entry : colors.exit}
                        />
                      </View>
                      <View style={styles.flexText}>
                        <Text
                          variant="titleMedium"
                          style={{ color: colors.onSurface, fontWeight: '700' }}
                        >
                          {t(r.action)}
                        </Text>
                        <Text
                          variant="bodySmall"
                          style={{ color: colors.onSurfaceVariant }}
                        >
                          {dateLabel(r.time, {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                          })}
                        </Text>
                      </View>
                      <Text
                        variant="titleLarge"
                        style={{
                          color: colors.onSurface,
                          fontWeight: '700',
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {r.time.slice(11, 16)}
                      </Text>
                      <Icon
                        source="pencil-outline"
                        size={18}
                        color={colors.onSurfaceVariant}
                      />
                    </View>
                    {correction && (
                      <View
                        style={[
                          styles.correctionBadge,
                          { backgroundColor: colors.warningContainer },
                        ]}
                      >
                        <Icon
                          source="clock-edit-outline"
                          size={14}
                          color={colors.onWarningContainer}
                        />
                        <Text
                          variant="labelMedium"
                          style={{
                            color: colors.onWarningContainer,
                            fontWeight: '600',
                          }}
                        >
                          {t('proposed')} · {localStamp(correction.proposed)}
                        </Text>
                      </View>
                    )}
                  </View>
                </TouchableRipple>
              </Surface>
            );
          })}
        </View>
      ) : (
        <Surface
          elevation={0}
          style={[
            styles.emptyCard,
            { backgroundColor: colors.surfaceContainerLow },
          ]}
        >
          <Icon
            source="calendar-blank-outline"
            size={28}
            color={colors.onSurfaceVariant}
          />
          <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
            {t(known ? 'empty' : 'unknown')}
          </Text>
        </Surface>
      )}

      {/* Material 3 Correction Dialog */}
      {edit && (
        <Portal>
          <Dialog
            visible
            onDismiss={() => setEdit(null)}
            style={[
              styles.dialog,
              { backgroundColor: colors.surfaceContainerHigh },
            ]}
          >
            <Dialog.Icon icon="pencil-outline" />
            <Dialog.Title style={styles.dialogTitle}>{t('edit')}</Dialog.Title>
            <Dialog.Content style={styles.dialogContent}>
              <View
                style={[
                  styles.originalBadge,
                  { backgroundColor: colors.surfaceContainerLowest },
                ]}
              >
                <Text
                  variant="labelLarge"
                  style={{ color: colors.onSurface, fontWeight: '600' }}
                >
                  {t(edit.action)} · {localStamp(edit.time)}
                </Text>
              </View>
              <TextInput
                mode="outlined"
                label={t('date')}
                value={date}
                onChangeText={setDate}
                left={<TextInput.Icon icon="calendar-today" />}
                outlineStyle={styles.inputOutline}
              />
              <TextInput
                mode="outlined"
                label={t('time')}
                value={time}
                onChangeText={setTime}
                left={<TextInput.Icon icon="clock-outline" />}
                outlineStyle={styles.inputOutline}
              />
            </Dialog.Content>
            <Dialog.Actions>
              <Button onPress={() => setEdit(null)}>{t('cancel')}</Button>
              <Button mode="contained" disabled={busy} onPress={submit}>
                {t('edit')}
              </Button>
            </Dialog.Actions>
          </Dialog>
        </Portal>
      )}

      <Button
        mode="text"
        icon="refresh"
        disabled={busy}
        onPress={() => run('refresh')}
      >
        {t('sync')}
      </Button>
    </>
  );
}

const styles = StyleSheet.create({
  calendarCard: {
    borderRadius: 26,
    padding: 14,
    gap: 8,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthTitleWrap: {
    flex: 1,
    alignItems: 'center',
  },
  weekdayRow: {
    flexDirection: 'row',
    paddingTop: 4,
  },
  weekdayCell: {
    width: '14.285%',
    textAlign: 'center',
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cellSlot: {
    width: '14.285%',
    alignItems: 'center',
    paddingVertical: 3,
  },
  dayCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  dayDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  monthFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    paddingHorizontal: 6,
    marginTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  monthStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dayHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    paddingTop: 4,
    gap: 10,
  },
  flexText: {
    flex: 1,
    gap: 2,
  },
  durationPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  punchList: {
    gap: 10,
  },
  punchCard: {
    borderRadius: 20,
    overflow: 'hidden',
  },
  punchRipple: {
    padding: 14,
  },
  punchContent: {
    gap: 10,
  },
  punchMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  punchIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  correctionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  emptyCard: {
    borderRadius: 22,
    paddingVertical: 28,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 8,
  },
  dialog: {
    borderRadius: 28,
  },
  dialogTitle: {
    textAlign: 'center',
  },
  dialogContent: {
    gap: 12,
  },
  originalBadge: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    alignItems: 'center',
  },
  inputOutline: {
    borderRadius: 14,
  },
});
