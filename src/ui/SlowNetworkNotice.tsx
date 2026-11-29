import { useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isNetworkSlow, onNetworkSlowChange } from '@/api/client';

import { AppText } from './components';
import { enter, exit } from './motion';
import { colors, space } from './theme';

/**
 * Small pill at the top of the screen while a request is running long. Our hosting sleeps when
 * idle and takes about a minute to wake, so a slow first request is expected, not broken.
 */
export function SlowNetworkNotice() {
  const slow = useSyncExternalStore(onNetworkSlowChange, isNetworkSlow, isNetworkSlow);
  const insets = useSafeAreaInsets();
  if (!slow) return null;
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + space.sm }]}>
      <Animated.View
        entering={enter.pop()}
        exiting={exit.fade()}
        style={styles.pill}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
      >
        <View style={styles.dot} />
        <AppText variant="caption" color={colors.white}>
          Waking up Vine, this can take a minute
        </AppText>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 1000 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.ink,
    borderRadius: 999,
    paddingVertical: space.sm,
    paddingHorizontal: space.lg,
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
});
