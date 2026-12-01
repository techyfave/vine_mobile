import { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Button, PressableScale } from './components';
import { duration, easing } from './motion';
import { colors, radius, space, stroke } from './theme';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEK_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const STEP_MINUTES = 15;

const pad = (n: number) => String(n).padStart(2, '0');

export function formatTime(d: Date): string {
  const h = d.getHours();
  return `${h % 12 || 12}:${pad(d.getMinutes())} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "Sun 3 Jan 2027" (the year only when it isn't this year). */
export function formatDay(d: Date): string {
  const year = d.getFullYear() === new Date().getFullYear() ? '' : ` ${d.getFullYear()}`;
  return `${DAYS[d.getDay()]} ${d.getDate()} ${(MONTHS[d.getMonth()] ?? '').slice(0, 3)}${year}`;
}

export function formatDateTime(d: Date): string {
  return `${formatDay(d)}, ${formatTime(d)}`;
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * A date-and-time field. Tapping it opens a sheet with a month calendar and times in 15-minute steps.
 * Pure JS (no native picker), so it ships in an over-the-air update and looks the same everywhere.
 */
export function DateTimeField({ label, value, onChange }: { label: string; value: Date; onChange: (d: Date) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <PressableScale accessibilityRole="button" accessibilityLabel={`${label}: ${formatDateTime(value)}`} onPress={() => setOpen(true)} style={styles.field}>
        <AppText variant="caption" color={colors.textMuted}>
          {label}
        </AppText>
        <AppText variant="bodyBold">{formatDateTime(value)}</AppText>
      </PressableScale>
      {open ? (
        <PickerSheet
          title={label}
          initial={value}
          onClose={() => setOpen(false)}
          onDone={(d) => {
            onChange(d);
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

function PickerSheet({ title, initial, onClose, onDone }: { title: string; initial: Date; onClose: () => void; onDone: (d: Date) => void }) {
  const insets = useSafeAreaInsets();
  const [picked, setPicked] = useState(initial);
  const [month, setMonth] = useState(() => new Date(initial.getFullYear(), initial.getMonth(), 1));
  const timeRow = useRef<ScrollView>(null);

  const firstWeekday = month.getDay();
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const today = new Date();

  const pickDay = (day: number) =>
    setPicked((p) => new Date(month.getFullYear(), month.getMonth(), day, p.getHours(), p.getMinutes()));
  const pickTime = (minutes: number) =>
    setPicked((p) => new Date(p.getFullYear(), p.getMonth(), p.getDate(), Math.floor(minutes / 60), minutes % 60));
  const shiftMonth = (by: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + by, 1));

  const pickedMinutes = picked.getHours() * 60 + picked.getMinutes();
  const times = Array.from({ length: (24 * 60) / STEP_MINUTES }, (_, i) => i * STEP_MINUTES);
  // Keep an off-step time (e.g. 9:10 from the server) selectable.
  if (!times.includes(pickedMinutes)) times.push(pickedMinutes);
  times.sort((a, b) => a - b);

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View entering={FadeIn.duration(duration.fast)} style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View entering={SlideInDown.duration(duration.base).easing(easing)} style={[styles.sheet, { paddingBottom: insets.bottom + space.md }]}>
        <AppText variant="heading">{title}</AppText>

        <View style={styles.monthRow}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => shiftMonth(-1)} style={styles.arrow}>
            <AppText variant="label">‹</AppText>
          </PressableScale>
          <AppText variant="label">
            {MONTHS[month.getMonth()]} {month.getFullYear()}
          </AppText>
          <PressableScale accessibilityRole="button" accessibilityLabel="Next month" onPress={() => shiftMonth(1)} style={styles.arrow}>
            <AppText variant="label">›</AppText>
          </PressableScale>
        </View>

        <View style={styles.grid}>
          {WEEK_LETTERS.map((d, i) => (
            <View key={`h${i}`} style={styles.cell}>
              <AppText variant="caption" color={colors.textMuted}>
                {d}
              </AppText>
            </View>
          ))}
          {cells.map((day, i) => {
            if (!day) return <View key={`e${i}`} style={styles.cell} />;
            const date = new Date(month.getFullYear(), month.getMonth(), day);
            const selected = sameDay(date, picked);
            const isToday = sameDay(date, today);
            return (
              <Pressable
                key={day}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={formatDay(date)}
                onPress={() => pickDay(day)}
                style={styles.cell}
              >
                <View style={[styles.day, isToday && styles.today, selected && styles.daySelected]}>
                  <AppText variant={selected ? 'bodyBold' : 'body'} color={selected ? colors.accent : colors.ink}>
                    {day}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: space.xs, paddingVertical: space.xs }}
          ref={timeRow}
          // Start with the chosen time in view (contentOffset only works on iOS).
          onLayout={() => timeRow.current?.scrollTo({ x: Math.max(0, times.indexOf(pickedMinutes) - 1) * 84, animated: false })}
        >
          {times.map((m) => {
            const selected = m === pickedMinutes;
            const t = new Date(2000, 0, 1, Math.floor(m / 60), m % 60);
            return (
              <PressableScale
                key={m}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => pickTime(m)}
                style={[styles.time, selected && styles.daySelected]}
              >
                <AppText variant="caption" color={selected ? colors.accent : colors.ink}>
                  {formatTime(t)}
                </AppText>
              </PressableScale>
            );
          })}
        </ScrollView>

        <Button title={`Set ${formatDateTime(picked)}`} onPress={() => onDone(picked)} />
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  field: {
    backgroundColor: colors.card,
    borderWidth: stroke,
    borderColor: colors.outline,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    gap: 2,
  },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(17,17,19,0.45)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    padding: space.lg,
    gap: space.md,
  },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: stroke,
    borderColor: colors.outline,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1.15, alignItems: 'center', justifyContent: 'center' },
  day: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  today: { borderWidth: stroke, borderColor: colors.outline },
  daySelected: { backgroundColor: colors.ink, borderColor: colors.ink },
  time: {
    width: 80,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    borderWidth: stroke,
    borderColor: colors.outline,
    backgroundColor: colors.card,
    alignItems: 'center',
  },
});
