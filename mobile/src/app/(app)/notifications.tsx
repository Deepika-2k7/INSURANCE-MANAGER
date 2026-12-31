import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { api } from '@/lib/api';

interface NotificationRecord {
  _id?: string;
  id?: string;
  title: string;
  message: string;
  type: string;
  policyId?: string | null;
  customerId?: string | null;
  isRead: boolean;
  createdAt: string;
}

export default function NotificationsScreen() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [updatingId, setUpdatingId] = useState('');

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    Promise.all([
      api.get<{ notifications: NotificationRecord[] }>('/notifications?limit=100'),
      api.get<{ unreadCount: number }>('/notifications/unread-count'),
    ]).then(([list, count]) => {
      if (!active) return;
      setNotifications(list.data.notifications);
      setUnreadCount(count.data.unreadCount);
    }).catch(() => {
      if (active) setLoadError('Could not load notifications. Check the connection and try again.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]));

  useEffect(() => {
    const subscription = Notifications.addNotificationReceivedListener(() => {
      setAttempt((value) => value + 1);
    });
    return () => subscription.remove();
  }, []);

  async function markRead(notification: NotificationRecord): Promise<boolean> {
    const id = notification._id ?? notification.id;
    if (!id) return false;
    if (notification.isRead) return true;
    if (updatingId === id) return false;
    setUpdatingId(id);
    setActionError('');
    try {
      const { data } = await api.patch<{ notification: NotificationRecord }>(`/notifications/${id}/read`);
      setNotifications((current) => current.map((item) => (item._id ?? item.id) === id ? data.notification : item));
      setUnreadCount((count) => Math.max(0, count - 1));
      return true;
    } catch {
      setActionError('Could not mark this notification as read. Please try again.');
      return false;
    } finally {
      setUpdatingId('');
    }
  }

  async function openRelated(notification: NotificationRecord) {
    const destination = notification.type === 'PAYMENT_CONFIRMATION'
      ? '/payments'
      : notification.policyId || notification.type.startsWith('PREMIUM_')
        ? '/policies'
        : notification.customerId
          ? '/customers'
          : null;
    if (!destination) return;
    await markRead(notification);
    router.push(destination);
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Pressable onPress={() => router.back()} style={styles.back}><Text style={styles.backText}>‹  Dashboard</Text></Pressable>
      <Text style={styles.eyebrow}>WORKSPACE</Text>
      <View style={styles.headingRow}><Text style={styles.title}>Notifications</Text><View style={styles.badge}><Text style={styles.badgeText}>{unreadCount.toLocaleString()} unread</Text></View></View>
      <Text style={styles.description}>Policy reminders and account updates for your workspace.</Text>
      {actionError ? <View style={styles.actionError}><Text style={styles.actionErrorText}>{actionError}</Text></View> : null}
      {loading ? <View style={styles.loading}><ActivityIndicator color="#2159D1" /><Text style={styles.muted}>Loading notifications…</Text></View> : null}
      {!loading && loadError ? <View style={styles.message}><Text style={styles.messageText}>{loadError}</Text><Pressable onPress={() => setAttempt((value) => value + 1)} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable></View> : null}
      {!loading && !loadError && notifications.length === 0 ? <View style={styles.message}><Text style={styles.emptyTitle}>You’re all caught up</Text><Text style={styles.muted}>New reminders and updates will appear here.</Text></View> : null}
      {!loading && !loadError ? notifications.map((notification) => {
        const id = notification._id ?? notification.id ?? `${notification.title}-${notification.createdAt}`;
        const busy = updatingId === id;
        const hasDestination = notification.type === 'PAYMENT_CONFIRMATION' || Boolean(notification.policyId || notification.customerId || notification.type.startsWith('PREMIUM_'));
        const createdAt = new Date(notification.createdAt);
        return (
          <View key={id} style={[styles.card, !notification.isRead && styles.unreadCard]}>
            <Pressable disabled={!hasDestination} onPress={() => void openRelated(notification)} accessibilityRole={hasDestination ? 'button' : undefined} accessibilityLabel={hasDestination ? `Open related ${notification.type} information` : undefined}>
              <View style={styles.cardHeading}><Text style={styles.notificationTitle}>{notification.title}</Text>{!notification.isRead ? <View style={styles.unreadDot} /> : null}</View>
              <Text style={styles.messageBody}>{notification.message}</Text>
              {hasDestination ? <Text style={styles.openHint}>Open related information  ›</Text> : null}
            </Pressable>
            <View style={styles.cardFooter}>
              <Text style={styles.meta}>{notification.type} · {Number.isNaN(createdAt.getTime()) ? notification.createdAt : createdAt.toLocaleString()}</Text>
              {!notification.isRead ? <Pressable onPress={() => void markRead(notification)} disabled={busy} style={styles.markRead}><Text style={styles.markReadText}>{busy ? 'Saving…' : 'Mark read'}</Text></Pressable> : <Text style={styles.readLabel}>Read</Text>}
            </View>
          </View>
        );
      }) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F6F8FC' },
  content: { width: '100%', maxWidth: 820, alignSelf: 'center', padding: 24, paddingTop: 20, paddingBottom: 44 },
  back: { alignSelf: 'flex-start', paddingVertical: 8, paddingRight: 12, marginBottom: 25 },
  backText: { color: '#2159D1', fontSize: 14, fontWeight: '700' },
  eyebrow: { color: '#2159D1', fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginBottom: 8 },
  headingRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  title: { color: '#162033', fontSize: 28, fontWeight: '700' },
  badge: { backgroundColor: '#E8EEFC', borderRadius: 20, paddingHorizontal: 9, paddingVertical: 5 },
  badgeText: { color: '#214FAF', fontSize: 11, fontWeight: '700' },
  description: { color: '#657187', fontSize: 14, lineHeight: 20, marginTop: 7, marginBottom: 23 },
  actionError: { backgroundColor: '#FEF3F2', borderColor: '#F7D5D2', borderWidth: 1, padding: 11, borderRadius: 10, marginBottom: 12 },
  actionErrorText: { color: '#B42318', fontSize: 12, lineHeight: 16 },
  loading: { minHeight: 100, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  muted: { color: '#798497', fontSize: 13, lineHeight: 18, marginTop: 5 },
  message: { backgroundColor: '#FFFFFF', padding: 19, borderRadius: 15, borderWidth: 1, borderColor: '#E9EDF4' },
  messageText: { color: '#B42318', fontSize: 13, lineHeight: 18 },
  emptyTitle: { color: '#263247', fontSize: 15, fontWeight: '700' },
  retry: { alignSelf: 'flex-start', backgroundColor: '#E8EEFC', borderRadius: 9, paddingVertical: 9, paddingHorizontal: 13, marginTop: 13 },
  retryText: { color: '#214FAF', fontSize: 13, fontWeight: '700' },
  card: { backgroundColor: '#FFFFFF', padding: 16, borderRadius: 14, borderWidth: 1, borderColor: '#E9EDF4', marginBottom: 10 },
  unreadCard: { borderColor: '#C7D5F4' },
  cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  notificationTitle: { flex: 1, color: '#202B3D', fontSize: 15, fontWeight: '700' },
  unreadDot: { width: 7, height: 7, borderRadius: 7, backgroundColor: '#2159D1' },
  messageBody: { color: '#657187', fontSize: 13, lineHeight: 19, marginTop: 7 },
  openHint: { color: '#2159D1', fontSize: 11, fontWeight: '700', marginTop: 9 },
  cardFooter: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 12 },
  meta: { color: '#8993A5', fontSize: 11, flex: 1 },
  markRead: { backgroundColor: '#E8EEFC', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  markReadText: { color: '#214FAF', fontSize: 11, fontWeight: '700' },
  readLabel: { color: '#8993A5', fontSize: 11, fontWeight: '600' },
});
