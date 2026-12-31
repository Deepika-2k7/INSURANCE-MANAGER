import { useCallback, useMemo, useState } from 'react';
import { AxiosError } from 'axios';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from '@/lib/api';

interface CustomerRecord {
  _id?: string;
  id?: string;
  archivedAt?: string | null;
}

type BillingFrequency = 'monthly' | 'quarterly' | 'semiannual' | 'annual';
type InstallmentStatus = 'paid' | 'due' | 'overdue';

interface PolicyRecord {
  _id?: string;
  id?: string;
  premiumAmount: number;
  currency: string;
  billingFrequency: BillingFrequency;
  isActive: boolean;
}

interface PaymentRecord {
  _id?: string;
  id?: string;
  amount: number;
  paidAt: string;
}

interface InstallmentRecord {
  dueDate: string;
  premiumAmount: number;
  paidAmount: number;
  status: InstallmentStatus;
}

interface BillingResponse {
  installments: InstallmentRecord[];
}

interface PolicyData {
  policy: PolicyRecord;
  payments: PaymentRecord[];
  installments: InstallmentRecord[];
}

interface ReportData {
  customers: CustomerRecord[];
  policies: PolicyData[];
}

interface GroupSummary {
  currency: string;
  frequency: BillingFrequency;
  collections: number;
  paymentCount: number;
  outstanding: number;
  overdueAmount: number;
  overdueCount: number;
  dueTodayAmount: number;
  dueTodayCount: number;
  upcomingAmount: number;
  upcomingCount: number;
}

type PeriodPreset = 'year' | 'month' | 'all' | 'custom';

function localDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function thisYearRange(): [string, string] {
  const today = new Date();
  return [`${today.getFullYear()}-01-01`, localDateString(today)];
}

function thisMonthRange(): [string, string] {
  const today = new Date();
  return [`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`, localDateString(today)];
}

function isValidDateInput(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function dateKey(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

function isInRange(value: string, startDate: string, endDate: string): boolean {
  const date = dateKey(value);
  return Boolean(date) && (!startDate || date >= startDate) && (!endDate || date <= endDate);
}

function displayDate(value: string): string {
  if (!value) return '—';
  const date = new Date(`${dateKey(value)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

function idOf(record: { _id?: string; id?: string }): string {
  return record._id ?? record.id ?? '';
}

function getApiError(error: unknown): string {
  if (error instanceof AxiosError) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    if (error.response?.status === 401) return 'Your session has expired. Sign in again to view reports.';
    return error.response ? 'The report data request failed. Please try again.' : 'Could not reach the server. Check your connection and try again.';
  }
  return error instanceof Error ? error.message : 'Could not load report data. Please try again.';
}

async function loadReportData(): Promise<ReportData> {
  const [customerResponse, policyResponse] = await Promise.all([
    api.get<{ customers: CustomerRecord[] }>('/customers?includeArchived=true'),
    api.get<{ policies: PolicyRecord[] }>('/policies'),
  ]);
  const policies = await Promise.all(policyResponse.data.policies.map(async (policy): Promise<PolicyData> => {
    const id = idOf(policy);
    if (!id) throw new Error('A policy record is missing its identifier.');
    const [billingResponse, paymentsResponse] = await Promise.all([
      api.get<BillingResponse>(`/policies/${id}/billing`),
      api.get<{ payments: PaymentRecord[] }>(`/policies/${id}/payments`),
    ]);
    return { policy, installments: billingResponse.data.installments, payments: paymentsResponse.data.payments };
  }));
  return { customers: customerResponse.data.customers, policies };
}

function makeSummaries(data: ReportData, startDate: string, endDate: string): GroupSummary[] {
  const groups = new Map<string, GroupSummary>();
  const getGroup = (currency: string, frequency: BillingFrequency): GroupSummary => {
    const normalizedCurrency = currency.toUpperCase();
    const key = `${normalizedCurrency}:${frequency}`;
    let summary = groups.get(key);
    if (!summary) {
      summary = {
        currency: normalizedCurrency, frequency, collections: 0, paymentCount: 0,
        outstanding: 0, overdueAmount: 0, overdueCount: 0,
        dueTodayAmount: 0, dueTodayCount: 0, upcomingAmount: 0, upcomingCount: 0,
      };
      groups.set(key, summary);
    }
    return summary;
  };
  const today = new Date().toISOString().slice(0, 10);

  for (const { policy, payments, installments } of data.policies) {
    const summary = getGroup(policy.currency, policy.billingFrequency);
    for (const payment of payments) {
      if (isInRange(payment.paidAt, startDate, endDate)) {
        summary.collections += payment.amount;
        summary.paymentCount += 1;
      }
    }

    // Inactive policies remain in policy counts and payment history, but are not
    // treated as accruing future/current installment obligations.
    if (!policy.isActive) continue;
    for (const installment of installments) {
      if (!isInRange(installment.dueDate, startDate, endDate)) continue;
      const remaining = Math.max(0, installment.premiumAmount - installment.paidAmount);
      if (!remaining) continue;
      summary.outstanding += remaining;
      const dueDate = dateKey(installment.dueDate);
      if (dueDate < today) {
        summary.overdueAmount += remaining;
        summary.overdueCount += 1;
      } else if (dueDate === today) {
        summary.dueTodayAmount += remaining;
        summary.dueTodayCount += 1;
      } else {
        summary.upcomingAmount += remaining;
        summary.upcomingCount += 1;
      }
    }
  }
  return [...groups.values()].sort((left, right) => left.currency.localeCompare(right.currency) || left.frequency.localeCompare(right.frequency));
}

export default function ReportsScreen() {
  const router = useRouter();
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const initialRange = thisYearRange();
  const [preset, setPreset] = useState<PeriodPreset>('year');
  const [startDraft, setStartDraft] = useState(initialRange[0]);
  const [endDraft, setEndDraft] = useState(initialRange[1]);
  const [startDate, setStartDate] = useState(initialRange[0]);
  const [endDate, setEndDate] = useState(initialRange[1]);
  const [dateError, setDateError] = useState('');

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setError('');
    loadReportData().then((value) => { if (active) setData(value); }).catch((caught: unknown) => {
      if (active) setError(getApiError(caught));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]));

  const summaries = useMemo(() => data ? makeSummaries(data, startDate, endDate) : [], [data, endDate, startDate]);
  const activeCustomers = data?.customers.filter((customer) => !customer.archivedAt).length ?? 0;
  const archivedCustomers = data?.customers.length ? data.customers.length - activeCustomers : 0;
  const activePolicies = data?.policies.filter(({ policy }) => policy.isActive).length ?? 0;
  const inactivePolicies = data?.policies.length ? data.policies.length - activePolicies : 0;

  function setPeriod(nextPreset: Exclude<PeriodPreset, 'custom'>) {
    let range: [string, string];
    if (nextPreset === 'year') range = thisYearRange();
    else if (nextPreset === 'month') range = thisMonthRange();
    else range = ['', ''];
    setPreset(nextPreset);
    setStartDraft(range[0]);
    setEndDraft(range[1]);
    setStartDate(range[0]);
    setEndDate(range[1]);
    setDateError('');
  }

  function applyCustomRange() {
    if (startDraft && !isValidDateInput(startDraft)) {
      setDateError('Enter a valid start date in YYYY-MM-DD format.');
      return;
    }
    if (endDraft && !isValidDateInput(endDraft)) {
      setDateError('Enter a valid end date in YYYY-MM-DD format.');
      return;
    }
    if (startDraft && endDraft && startDraft > endDraft) {
      setDateError('Start date must be on or before end date.');
      return;
    }
    setPreset('custom');
    setStartDate(startDraft);
    setEndDate(endDraft);
    setDateError('');
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Pressable onPress={() => router.back()} style={styles.back} accessibilityRole="button"><Text style={styles.backText}>‹  Dashboard</Text></Pressable>
      <Text style={styles.eyebrow}>WORKSPACE</Text>
      <Text style={styles.title}>Reports</Text>
      <Text style={styles.description}>Customer, policy and billing summaries from your existing records.</Text>

      {loading ? <View style={styles.loading}><ActivityIndicator color="#2159D1" /><Text style={styles.muted}>Preparing report data…</Text></View> : null}
      {!loading && error ? (
        <View style={styles.message}>
          <Text style={styles.cardTitle}>Unable to load report</Text>
          <Text style={styles.muted}>{error}</Text>
          <Pressable onPress={() => setAttempt((value) => value + 1)} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable>
        </View>
      ) : null}
      {!loading && !error && data ? (
        <>
          <SectionTitle title="Customers" subtitle="Includes archived customer records." />
          <View style={styles.metricGrid}>
            <Metric label="Total customers" value={data.customers.length} />
            <Metric label="Active customers" value={activeCustomers} tone="#20A885" />
            <Metric label="Archived customers" value={archivedCustomers} tone="#8993A5" />
          </View>

          <SectionTitle title="Policies" subtitle="Policy status is based on the saved active flag." />
          <View style={styles.metricGrid}>
            <Metric label="Total policies" value={data.policies.length} />
            <Metric label="Active" value={activePolicies} tone="#20A885" />
            <Metric label="Inactive" value={inactivePolicies} tone="#8993A5" />
          </View>

          <SectionTitle title="Date range" subtitle="Collections are grouped by payment date. Installments are grouped by due date." />
          <View style={styles.datePanel}>
            <View style={styles.presetRow}>
              <Preset label="This month" selected={preset === 'month'} onPress={() => setPeriod('month')} />
              <Preset label="This year" selected={preset === 'year'} onPress={() => setPeriod('year')} />
              <Preset label="All time" selected={preset === 'all'} onPress={() => setPeriod('all')} />
            </View>
            <View style={styles.dateInputs}>
              <DateField label="From" value={startDraft} onChangeText={(value) => { setStartDraft(value); setPreset('custom'); }} placeholder="YYYY-MM-DD" />
              <DateField label="Through" value={endDraft} onChangeText={(value) => { setEndDraft(value); setPreset('custom'); }} placeholder="YYYY-MM-DD" />
            </View>
            {dateError ? <Text style={styles.dateError}>{dateError}</Text> : null}
            <Pressable onPress={applyCustomRange} style={styles.applyButton}><Text style={styles.applyButtonText}>Apply date range</Text></Pressable>
            <Text style={styles.rangeCaption}>{startDate || endDate ? `${startDate ? displayDate(startDate) : 'Beginning'} – ${endDate ? displayDate(endDate) : 'No end date'}` : 'All dates'}</Text>
          </View>

          <SectionTitle title="Collections and outstanding dues" subtitle="Every amount is kept within its currency and billing frequency." />
          {summaries.length ? summaries.map((summary) => (
            <View key={`${summary.currency}-${summary.frequency}`} style={styles.summaryCard}>
              <View style={styles.summaryHeader}><View><Text style={styles.summaryTitle}>{summary.currency}</Text><Text style={styles.summarySubtitle}>{summary.frequency} billing</Text></View><View style={styles.groupTag}><Text style={styles.groupTagText}>{summary.currency} · {summary.frequency}</Text></View></View>
              <View style={styles.moneyRow}><MoneyMetric label="Collections" amount={summary.collections} currency={summary.currency} /><MoneyMetric label="Outstanding" amount={summary.outstanding} currency={summary.currency} tone="#BD781B" /></View>
              <View style={styles.countDivider} />
              <View style={styles.installmentGrid}>
                <InstallmentMetric label="Upcoming" count={summary.upcomingCount} amount={summary.upcomingAmount} currency={summary.currency} tone="#3C7BE8" />
                <InstallmentMetric label="Due today" count={summary.dueTodayCount} amount={summary.dueTodayAmount} currency={summary.currency} tone="#BD781B" />
                <InstallmentMetric label="Overdue" count={summary.overdueCount} amount={summary.overdueAmount} currency={summary.currency} tone="#C34451" />
              </View>
              <Text style={styles.paymentCount}>{summary.paymentCount.toLocaleString()} {summary.paymentCount === 1 ? 'payment' : 'payments'} in selected date range</Text>
            </View>
          )) : (
            <View style={styles.emptyState}>
              <Text style={styles.cardTitle}>No policy billing data</Text>
              <Text style={styles.muted}>Create a policy to see collections and installment summaries.</Text>
            </View>
          )}
          <Text style={styles.note}>Installment summaries use the backend billing schedule, currently returned from each policy’s start date through the next 370 days. Inactive policies are excluded from outstanding dues and upcoming/overdue counts; their recorded payments remain in collections.</Text>
        </>
      ) : null}
    </ScrollView>
  );
}

function SectionTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return <View style={styles.sectionHeading}><Text style={styles.sectionTitle}>{title}</Text><Text style={styles.sectionSubtitle}>{subtitle}</Text></View>;
}

function Metric({ label, value, tone = '#2159D1' }: { label: string; value: number; tone?: string }) {
  return <View style={styles.metric}><View style={[styles.metricMark, { backgroundColor: tone }]} /><Text style={styles.metricLabel}>{label}</Text><Text style={styles.metricValue}>{value.toLocaleString()}</Text></View>;
}

function MoneyMetric({ label, amount, currency, tone = '#2159D1' }: { label: string; amount: number; currency: string; tone?: string }) {
  return <View style={styles.moneyMetric}><Text style={styles.moneyLabel}>{label}</Text><Text style={[styles.moneyValue, { color: tone }]}>{currency} {amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</Text></View>;
}

function InstallmentMetric({ label, count, amount, currency, tone }: { label: string; count: number; amount: number; currency: string; tone: string }) {
  return <View style={styles.installmentMetric}><View style={styles.installmentHeading}><View style={[styles.smallDot, { backgroundColor: tone }]} /><Text style={styles.installmentLabel}>{label}</Text></View><Text style={styles.installmentCount}>{count.toLocaleString()}</Text><Text style={styles.installmentAmount}>{currency} {amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</Text></View>;
}

function Preset({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} style={[styles.preset, selected && styles.presetActive]}><Text style={[styles.presetText, selected && styles.presetTextActive]}>{label}</Text></Pressable>;
}

function DateField({ label, ...props }: React.ComponentProps<typeof TextInput> & { label: string }) {
  return <View style={styles.dateField}><Text style={styles.dateLabel}>{label}</Text><TextInput {...props} style={styles.dateInput} autoCapitalize="none" maxLength={10} keyboardType="numbers-and-punctuation" /></View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F6F8FC' },
  content: { width: '100%', maxWidth: 850, alignSelf: 'center', padding: 22, paddingTop: 20, paddingBottom: 44 },
  back: { alignSelf: 'flex-start', paddingVertical: 8, paddingRight: 12, marginBottom: 21 },
  backText: { color: '#2159D1', fontSize: 14, fontWeight: '700' },
  eyebrow: { color: '#2159D1', fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginBottom: 8 },
  title: { color: '#162033', fontSize: 28, fontWeight: '700' },
  description: { color: '#657187', fontSize: 14, lineHeight: 20, marginTop: 7, marginBottom: 22 },
  loading: { minHeight: 130, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  muted: { color: '#798497', fontSize: 13, lineHeight: 18, marginTop: 5 },
  message: { backgroundColor: '#FFFFFF', padding: 19, borderRadius: 15, borderWidth: 1, borderColor: '#E9EDF4' },
  cardTitle: { color: '#263247', fontSize: 15, fontWeight: '700' },
  retry: { alignSelf: 'flex-start', backgroundColor: '#E8EEFC', borderRadius: 9, paddingVertical: 9, paddingHorizontal: 13, marginTop: 13 },
  retryText: { color: '#214FAF', fontSize: 13, fontWeight: '700' },
  sectionHeading: { marginTop: 23, marginBottom: 11 },
  sectionTitle: { color: '#263247', fontSize: 17, fontWeight: '700' },
  sectionSubtitle: { color: '#8993A5', fontSize: 12, lineHeight: 16, marginTop: 4 },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metric: { flexGrow: 1, flexBasis: 155, minHeight: 101, backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#E9EDF4' },
  metricMark: { width: 7, height: 7, borderRadius: 7, marginBottom: 12 },
  metricLabel: { color: '#798497', fontSize: 11, fontWeight: '600' },
  metricValue: { color: '#202B3D', fontSize: 22, fontWeight: '700', marginTop: 5 },
  datePanel: { backgroundColor: '#FFFFFF', borderRadius: 15, padding: 15, borderWidth: 1, borderColor: '#E9EDF4' },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 13 },
  preset: { flex: 1, alignItems: 'center', borderRadius: 9, backgroundColor: '#F4F6F9', paddingVertical: 9, paddingHorizontal: 6 },
  presetActive: { backgroundColor: '#E8EEFC' },
  presetText: { color: '#667085', fontSize: 11, fontWeight: '600' },
  presetTextActive: { color: '#214FAF' },
  dateInputs: { flexDirection: 'row', gap: 10 },
  dateField: { flex: 1, gap: 5 },
  dateLabel: { color: '#798497', fontSize: 11, fontWeight: '600' },
  dateInput: { minHeight: 42, borderWidth: 1, borderColor: '#DCE3ED', borderRadius: 9, paddingHorizontal: 10, color: '#263247', backgroundColor: '#FFFFFF', fontSize: 12 },
  dateError: { color: '#B42318', fontSize: 12, marginTop: 8 },
  applyButton: { alignSelf: 'flex-start', backgroundColor: '#2159D1', borderRadius: 9, paddingVertical: 9, paddingHorizontal: 12, marginTop: 11 },
  applyButtonText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  rangeCaption: { color: '#8993A5', fontSize: 11, marginTop: 9 },
  summaryCard: { backgroundColor: '#FFFFFF', borderRadius: 15, padding: 15, borderWidth: 1, borderColor: '#E9EDF4', marginBottom: 10 },
  summaryHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  summaryTitle: { color: '#202B3D', fontSize: 17, fontWeight: '800' },
  summarySubtitle: { color: '#8993A5', fontSize: 11, marginTop: 3 },
  groupTag: { backgroundColor: '#F2F5FB', borderRadius: 7, paddingHorizontal: 8, paddingVertical: 5 },
  groupTagText: { color: '#657187', fontSize: 10, fontWeight: '700' },
  moneyRow: { flexDirection: 'row', gap: 10, marginTop: 15 },
  moneyMetric: { flex: 1, minWidth: 0, backgroundColor: '#F8FAFC', borderRadius: 10, padding: 11 },
  moneyLabel: { color: '#798497', fontSize: 11, fontWeight: '600' },
  moneyValue: { fontSize: 16, fontWeight: '700', marginTop: 5, flexShrink: 1 },
  countDivider: { height: 1, backgroundColor: '#F0F2F5', marginVertical: 13 },
  installmentGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  installmentMetric: { flex: 1, minWidth: 0, backgroundColor: '#FFFFFF' },
  installmentHeading: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  smallDot: { width: 6, height: 6, borderRadius: 6 },
  installmentLabel: { color: '#798497', fontSize: 10, fontWeight: '600' },
  installmentCount: { color: '#263247', fontSize: 18, fontWeight: '700', marginTop: 7 },
  installmentAmount: { color: '#657187', fontSize: 10, marginTop: 2 },
  paymentCount: { color: '#8993A5', fontSize: 10, marginTop: 13 },
  emptyState: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#E9EDF4' },
  note: { color: '#8993A5', fontSize: 11, lineHeight: 16, marginTop: 9 },
});
