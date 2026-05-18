import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fontFamily, fontSize, spacing, borderRadius } from '../theme';

interface State {
  error: Error | null;
  info: { componentStack?: string } | null;
}

interface Props {
  children: React.ReactNode;
  /** Optional label shown above the error so we know which boundary fired. */
  label?: string;
}

/**
 * Wraps a screen so a render error becomes a visible diagnostic instead of
 * a blank/grey screen. The fallback shows the message + the first chunk of
 * the component stack and a "Try again" button.
 */
export default class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null, info: null };

  static getDerivedStateFromError(error: Error): State {
    return { error, info: null };
  }

  componentDidCatch(error: Error, info: { componentStack?: string }) {
    this.setState({ error, info });
    console.warn('ErrorBoundary caught', this.props.label ?? '', error?.message, info?.componentStack);
  }

  reset = () => this.setState({ error: null, info: null });

  render() {
    if (!this.state.error) return this.props.children;
    const stack = (this.state.info?.componentStack ?? '').trim();
    return (
      <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.root}>
        <View style={styles.card}>
          <View style={styles.iconWrap}>
            <Ionicons name="alert-circle" size={28} color={colors.error} />
          </View>
          <Text style={styles.title}>This screen hit an error</Text>
          {this.props.label ? <Text style={styles.label}>{this.props.label}</Text> : null}
          <Text style={styles.message} selectable>
            {this.state.error.message || String(this.state.error)}
          </Text>
          {!!stack && (
            <View style={styles.stackBox}>
              <Text style={styles.stack} selectable>{stack.slice(0, 1200)}</Text>
            </View>
          )}
          <TouchableOpacity style={styles.btn} onPress={this.reset} activeOpacity={0.85}>
            <Ionicons name="refresh" size={16} color="#fff" />
            <Text style={styles.btnText}>Try again</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }
}

const styles = StyleSheet.create({
  root: { padding: spacing.lg, flexGrow: 1, justifyContent: 'center' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  iconWrap: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: '#FEF2F2',
    justifyContent: 'center', alignItems: 'center',
    marginBottom: spacing.md,
  },
  title: { fontFamily: fontFamily.bold, fontSize: fontSize.lg, color: colors.text },
  label: { fontFamily: fontFamily.semiBold, fontSize: 10, color: colors.textMuted, letterSpacing: 1, marginTop: 4 },
  message: { fontFamily: fontFamily.regular, fontSize: fontSize.sm, color: colors.error, marginTop: spacing.md, lineHeight: 20 },
  stackBox: {
    marginTop: spacing.md,
    backgroundColor: colors.surfaceAlt,
    padding: spacing.md,
    borderRadius: borderRadius.sm,
  },
  stack: { fontFamily: 'monospace', fontSize: 11, color: colors.textSecondary, lineHeight: 16 },
  btn: {
    marginTop: spacing.lg,
    backgroundColor: colors.primary,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.sm,
  },
  btnText: { fontFamily: fontFamily.bold, fontSize: fontSize.sm, color: '#fff' },
});
