import { useEffect, useMemo, useState } from 'react';
import { AxiosError } from 'axios';
import { useRouter } from 'expo-router';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { api } from '@/lib/api';

type PaymentStatus = 'paid' | 'due' | 'overdue';
type StatusFilter = 'all' | PaymentStatus;

interface Customer {
  _id?: string;
  id?: string;
  name: string;
}

interface Policy {
  _id?: string;
  id?: string;
  customerId: string | { _id?: string; id?: string };
  policyNumber: string;
  provider: string;
  type: string;
  premiumAmount: number;
  currency: string;
  isActive: boolean;
}

interface PaymentRecord {
  _id?: string;
  id?: string;
  policyId?: string;
  dueDate: string;
  amount: number;
  paidAt: string;
  method?: string;
  reference?: string;
  notes?: string;
}

interface Installment {
  dueDate: string;
  premiumAmount: number;
  paidAmount: number;
  status: PaymentStatus;
}

interface Billing {
  status: PaymentStatus;
  nextDueDate: string | null;
  installments: Installment[];
}

interface PolicyBundle {
  policy: Policy;
  billing: Billing | null;
  payments: PaymentRecord[];
}

interface PaymentRow {
  id: string;
  kind: 'payment' | 'installment';
  status: PaymentStatus;
  policyId: string;
  policyNumber: string;
  provider: string;
  customerName: string;
  currency: string;
  amount: number;
  dueDate: string;
  paidAt?: string;
  method?: string;
  reference?: string;
  notes?: string;
}

interface PaymentForm {
  policyId: string;
  dueDate: string;
  amount: string;
  paidAt: string;
  method: string;
  reference: string;
  notes: string;
}

const statusOptions: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'All activity' },
  { value: 'paid', label: 'Paid' },
  { value: 'due', label: 'Due' },
  { value: 'overdue', label: 'Overdue' },
];

function idOf(value: string | { _id?: string; id?: string } | undefined): string {
  if (!value) return '';
  return typeof value === 'string' ? value : value._id ?? value.id ?? '';
}

function policyId(policy: Policy): string {
  return policy._id ?? policy.id ?? '';
}

function localDateInput(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDate(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function apiError(error: unknown): string {
  if (error instanceof AxiosError) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    if (error.response?.status === 401) return 'Your session has expired. Sign in again to continue.';
    return error.response ? 'The request could not be completed. Please try again.' : 'Could not reach the server. Check your connection and try again.';
  }
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function sameDayIso(left: string, right: string): boolean {
  return left.slice(0, 10) === right.slice(0, 10);
}

export default function PaymentsScreen() {
  const router = useRouter();
  const [bundles, setBundles] = useState<PolicyBundle[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [policyFilter, setPolicyFilter] = useState('');
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [success, setSuccess] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [form, setForm] = useState<PaymentForm>({ policyId: '', dueDate: '', amount: '', paidAt: localDateInput(), method: '', reference: '', notes: '' });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setListError('');
    Promise.all([
      api.get<{ policies: Policy[] }>('/policies'),
      api.get<{ customers: Customer[] }>('/customers'),
    ]).then(async ([policyResponse, customerResponse]) => {
      const customerNames = new Map(customerResponse.data.customers.map((customer) => [idOf(customer), customer.name]));
      const nextBundles = await Promise.all(policyResponse.data.policies.map(async (policy): Promise<PolicyBundle> => {
        const id = policyId(policy);
        if (!id) return { policy, billing: null, payments: [] };
        const [billingResult, paymentsResult] = await Promise.allSettled([
          api.get<Billing>(`/policies/${id}/billing`),
          api.get<{ payments: PaymentRecord[] }>(`/policies/${id}/payments`),
        ]);
        return {
          policy: { ...policy, customerName: customerNames.get(idOf(policy.customerId)) } as Policy,
          billing: billingResult.status === 'fulfilled' ? billingResult.value.data : null,
          payments: paymentsResult.status === 'fulfilled' ? paymentsResult.value.data.payments : [],
        };
      }));
      if (active) {
        setBundles(nextBundles);
        setCustomers(customerResponse.data.customers);
      }
    }).catch((error: unknown) => {
      if (active) setListError(apiError(error));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [refreshVersion]);

  const policyNames = useMemo(() => new Map(bundles.map(({ policy }) => [policyId(policy), policy.policyNumber])), [bundles]);
  const customerNames = useMemo(() => new Map(customers.map((customer) => [idOf(customer), customer.name])), [customers]);

  const activity = useMemo<PaymentRow[]>(() => {
    const rows: PaymentRow[] = [];
    for (const bundle of bundles) {
      const { policy, billing, payments } = bundle;
      const id = policyId(policy);
      const customerName = customerNames.get(idOf(policy.customerId)) ?? 'Customer';
      for (const payment of payments) {
        rows.push({
          id: payment._id ?? payment.id ?? `${id}-${payment.dueDate}-${payment.paidAt}-${payment.amount}`,
          kind: 'payment',
          status: 'paid',
          policyId: id,
          policyNumber: policy.policyNumber,
          provider: policy.provider,
          customerName,
          currency: policy.currency,
          amount: payment.amount,
          dueDate: payment.dueDate,
          paidAt: payment.paidAt,
          method: payment.method,
          reference: payment.reference,
          notes: payment.notes,
        });
      }
      for (const installment of billing?.installments ?? []) {
        const remaining = Math.max(0, installment.premiumAmount - installment.paidAmount);
        if (remaining <= 0) continue;
        rows.push({
          id: `${id}-${installment.dueDate}-outstanding`,
          kind: 'installment',
          status: installment.status,
          policyId: id,
          policyNumber: policy.policyNumber,
          provider: policy.provider,
          customerName,
          currency: policy.currency,
          amount: remaining,
          dueDate: installment.dueDate,
        });
      }
    }
    return rows.sort((left, right) => {
      const leftDate = left.kind === 'payment' ? left.paidAt ?? left.dueDate : left.dueDate;
      const rightDate = right.kind === 'payment' ? right.paidAt ?? right.dueDate : right.dueDate;
      return rightDate.localeCompare(leftDate);
    });
  }, [bundles, customerNames]);

  const filteredActivity = useMemo(() => {
    const term = search.trim().toLowerCase();
    return activity.filter((row) => {
      const textMatch = !term || [row.policyNumber, row.provider, row.customerName, row.method ?? '', row.reference ?? '', row.notes ?? ''].some((value) => value.toLowerCase().includes(term));
      return textMatch && (statusFilter === 'all' || row.status === statusFilter) && (!policyFilter || row.policyId === policyFilter);
    });
  }, [activity, policyFilter, search, statusFilter]);

  const eligiblePolicies = useMemo(() => bundles.filter(({ policy, billing }) => policy.isActive && billing?.installments.some((installment) => installment.paidAmount < installment.premiumAmount)), [bundles]);
  const chosenBundle = bundles.find(({ policy }) => policyId(policy) === form.policyId);
  const eligibleInstallments = (chosenBundle?.billing?.installments ?? []).filter((installment) => installment.paidAmount < installment.premiumAmount);
  const selectedInstallment = eligibleInstallments.find((installment) => sameDayIso(installment.dueDate, form.dueDate));
  const policyFilterName = policyNames.get(policyFilter);

  function openPaymentForm() {
    const first = eligiblePolicies[0];
    if (!first) {
      setListError('There are no active policies with an unpaid installment available for payment.');
      return;
    }
    const firstInstallment = first.billing?.installments.find((installment) => installment.paidAmount < installment.premiumAmount);
    if (!firstInstallment) return;
    const remaining = Math.max(0, firstInstallment.premiumAmount - firstInstallment.paidAmount);
    setForm({ policyId: policyId(first.policy), dueDate: firstInstallment.dueDate.slice(0, 10), amount: remaining.toFixed(2), paidAt: localDateInput(), method: '', reference: '', notes: '' });
    setFormError('');
    setListError('');
    setModalVisible(true);
  }

  function selectPolicy(id: string) {
    const bundle = bundles.find((item) => policyId(item.policy) === id);
    const nextInstallment = bundle?.billing?.installments.find((installment) => installment.paidAmount < installment.premiumAmount);
    const remaining = nextInstallment ? Math.max(0, nextInstallment.premiumAmount - nextInstallment.paidAmount) : 0;
    setForm((current) => ({ ...current, policyId: id, dueDate: nextInstallment?.dueDate.slice(0, 10) ?? '', amount: remaining ? remaining.toFixed(2) : '' }));
    setFormError('');
  }

  function selectInstallment(installment: Installment) {
    const remaining = Math.max(0, installment.premiumAmount - installment.paidAmount);
    setForm((current) => ({ ...current, dueDate: installment.dueDate.slice(0, 10), amount: remaining.toFixed(2) }));
    setFormError('');
  }

  function validatePayment(): string {
    if (!chosenBundle || !chosenBundle.policy.isActive) return 'Choose an active policy.';
    if (!selectedInstallment) return 'Choose an unpaid scheduled installment for this policy.';
    const amount = Number(form.amount);
    if (!form.amount.trim() || !Number.isFinite(amount) || amount <= 0) return 'Enter a payment amount greater than zero.';
    const remaining = Math.max(0, selectedInstallment.premiumAmount - selectedInstallment.paidAmount);
    if (amount > remaining) return `Amount cannot exceed the remaining installment balance (${chosenBundle.policy.currency} ${remaining.toLocaleString()}).`;
    const duplicate = chosenBundle.payments.some((payment) => sameDayIso(payment.dueDate, form.dueDate) && payment.amount === amount);
    if (duplicate) return 'A payment with this amount is already recorded for the selected installment.';
    if (!validDate(form.paidAt)) return 'Enter a valid payment date in YYYY-MM-DD format.';
    if (form.paidAt > localDateInput()) return 'Payment date cannot be in the future.';
    if (form.method.trim().length > 60) return 'Payment method must be 60 characters or fewer.';
    if (form.reference.trim().length > 120) return 'Reference must be 120 characters or fewer.';
    if (form.notes.trim().length > 1000) return 'Notes must be 1,000 characters or fewer.';
    return '';
  }

  async function recordPayment() {
    const validation = validatePayment();
    if (validation) {
      setFormError(validation);
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await api.post(`/policies/${form.policyId}/payments`, {
        dueDate: form.dueDate,
        amount: Number(form.amount),
        paidAt: form.paidAt,
        method: form.method.trim() || undefined,
        reference: form.reference.trim() || undefined,
        notes: form.notes.trim() || undefined,
      });
      setModalVisible(false);
      setSuccess('Payment recorded successfully.');
      setRefreshVersion((version) => version + 1);
    } catch (error) {
      setFormError(apiError(error));
      if (error instanceof AxiosError && error.response?.status === 409) setRefreshVersion((version) => version + 1);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={styles.back}><Text style={styles.backText}>‹  Dashboard</Text></Pressable>
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={styles.eyebrow}>WORKSPACE</Text>
            <Text style={styles.title}>Payments</Text>
            <Text style={styles.description}>Payment records and outstanding policy installments.</Text>
          </View>
          <Pressable onPress={openPaymentForm} style={styles.addButton} accessibilityRole="button"><Text style={styles.addButtonText}>＋  Record</Text></Pressable>
        </View>

        {success ? <Pressable onPress={() => setSuccess('')} style={styles.successBanner}><Text style={styles.successText}>✓  {success}</Text><Text style={styles.dismissText}>Dismiss</Text></Pressable> : null}
        <View style={styles.searchBox}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput value={search} onChangeText={setSearch} style={styles.searchInput} placeholder="Search policy, customer, method or reference" placeholderTextColor="#98A2B3" autoCapitalize="none" autoCorrect={false} accessibilityLabel="Search payments" />
          {search ? <Pressable onPress={() => setSearch('')}><Text style={styles.clearSearch}>Clear</Text></Pressable> : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {statusOptions.map((option) => <Pressable key={option.value} onPress={() => setStatusFilter(option.value)} style={[styles.filterChip, statusFilter === option.value && styles.filterChipActive]}><Text style={[styles.filterText, statusFilter === option.value && styles.filterTextActive]}>{option.label}</Text></Pressable>)}
          {bundles.length ? <Pressable onPress={() => setPolicyFilter((value) => value ? '' : '__choose__')} style={[styles.filterChip, policyFilter && styles.filterChipActive]}><Text numberOfLines={1} style={[styles.filterText, policyFilter && styles.filterTextActive]}>{policyFilterName ?? (policyFilter === '__choose__' ? 'Choose policy' : 'All policies')}  ⌄</Text></Pressable> : null}
          {policyFilter && policyFilter !== '__choose__' ? <Pressable onPress={() => setPolicyFilter('')} style={styles.clearFilter}><Text style={styles.clearFilterText}>Clear policy</Text></Pressable> : null}
        </ScrollView>
        {policyFilter === '__choose__' ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.policyChips}>{bundles.map(({ policy }) => <Pressable key={policyId(policy)} onPress={() => setPolicyFilter(policyId(policy))} style={styles.policyChip}><Text style={styles.policyChipText}>{policy.policyNumber}</Text></Pressable>)}</ScrollView> : null}

        {listError ? <View style={styles.errorBanner}><Text style={styles.errorText}>{listError}</Text><Pressable onPress={() => setRefreshVersion((value) => value + 1)}><Text style={styles.retryText}>Retry</Text></Pressable></View> : null}
        {loading ? <View style={styles.loadingState}><ActivityIndicator color="#2159D1" /><Text style={styles.stateText}>Loading payment activity…</Text></View> : null}
        {!loading && !listError && filteredActivity.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyMark}><Text style={styles.emptyMarkText}>PA</Text></View>
            <Text style={styles.emptyTitle}>{search || statusFilter !== 'all' || policyFilter ? 'No matching payment activity' : 'No payment activity yet'}</Text>
            <Text style={styles.stateText}>{search || statusFilter !== 'all' || policyFilter ? 'Try another search or filter.' : 'Recorded payments and unpaid installments will appear here.'}</Text>
            {!search && statusFilter === 'all' && !policyFilter && eligiblePolicies.length ? <Pressable onPress={openPaymentForm} style={styles.emptyAction}><Text style={styles.emptyActionText}>Record a payment</Text></Pressable> : null}
          </View>
        ) : null}
        {!loading && filteredActivity.length ? <Text style={styles.resultsLabel}>{filteredActivity.length} {filteredActivity.length === 1 ? 'record' : 'records'}</Text> : null}
        {!loading ? filteredActivity.map((row) => <ActivityCard key={row.id} row={row} />) : null}
      </ScrollView>

      <Modal visible={modalVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => { if (!saving) setModalVisible(false); }}>
        <KeyboardAvoidingView style={styles.modalRoot} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
            <View style={styles.modalHeader}>
              <View><Text style={styles.eyebrow}>PAYMENT ENTRY</Text><Text style={styles.modalTitle}>Record payment</Text></View>
              <Pressable onPress={() => setModalVisible(false)} disabled={saving} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="Close"><Text style={styles.closeButtonText}>×</Text></Pressable>
            </View>
            <Text style={styles.formIntro}>Select the policy and outstanding installment this payment belongs to.</Text>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Policy *</Text>
              <View style={styles.policyOptions}>
                {eligiblePolicies.map(({ policy }) => {
                  const id = policyId(policy);
                  const customer = customerNames.get(idOf(policy.customerId)) ?? 'Customer';
                  return <Pressable key={id} onPress={() => selectPolicy(id)} style={[styles.policyOption, form.policyId === id && styles.policyOptionActive]}><Text style={[styles.policyOptionTitle, form.policyId === id && styles.policyOptionTitleActive]}>{policy.policyNumber}</Text><Text style={styles.policyOptionSubtitle}>{customer} · {policy.provider}</Text></Pressable>;
                })}
              </View>
            </View>
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Unpaid installment *</Text>
              {eligibleInstallments.length ? <View style={styles.installmentOptions}>{eligibleInstallments.map((installment) => {
                const remaining = Math.max(0, installment.premiumAmount - installment.paidAmount);
                const active = sameDayIso(installment.dueDate, form.dueDate);
                return <Pressable key={installment.dueDate} onPress={() => selectInstallment(installment)} style={[styles.installmentOption, active && styles.installmentOptionActive]}><Text style={[styles.installmentOptionDate, active && styles.installmentOptionDateActive]}>{formatDate(installment.dueDate)}</Text><Text style={styles.installmentOptionBalance}>Balance {chosenBundle?.policy.currency ?? ''} {remaining.toLocaleString()}</Text><StatusBadge status={installment.status} /></Pressable>;
              })}</View> : <Text style={styles.inlineHint}>Choose an active policy with an unpaid scheduled installment.</Text>}
            </View>
            <View style={styles.fieldGroup}><Text style={styles.fieldLabel}>Payment amount *</Text><TextInput value={form.amount} onChangeText={(value) => { setForm((current) => ({ ...current, amount: value })); setFormError(''); }} style={styles.input} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor="#98A2B3" /></View>
            {selectedInstallment && chosenBundle ? <Text style={styles.balanceHint}>Remaining balance: {chosenBundle.policy.currency} {Math.max(0, selectedInstallment.premiumAmount - selectedInstallment.paidAmount).toLocaleString()}</Text> : null}
            <Field label="Payment date * (YYYY-MM-DD)" value={form.paidAt} onChangeText={(value) => setForm((current) => ({ ...current, paidAt: value }))} placeholder={localDateInput()} maxLength={10} />
            <Field label="Method" value={form.method} onChangeText={(value) => setForm((current) => ({ ...current, method: value }))} placeholder="Cash, bank transfer, card…" maxLength={60} />
            <Field label="Reference" value={form.reference} onChangeText={(value) => setForm((current) => ({ ...current, reference: value }))} placeholder="Transaction or receipt reference" maxLength={120} autoCapitalize="characters" />
            <Field label="Notes" value={form.notes} onChangeText={(value) => setForm((current) => ({ ...current, notes: value }))} placeholder="Optional payment notes" maxLength={1000} multiline />
            {formError ? <Text style={styles.formError} accessibilityRole="alert">{formError}</Text> : null}
            <View style={styles.formButtons}><Pressable onPress={() => setModalVisible(false)} disabled={saving} style={styles.cancelButton}><Text style={styles.cancelText}>Cancel</Text></Pressable><Pressable onPress={() => void recordPayment()} disabled={saving || !eligibleInstallments.length} style={[styles.submitButton, (saving || !eligibleInstallments.length) && styles.disabledButton]}>{saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitButtonText}>Record payment</Text>}</Pressable></View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function ActivityCard({ row }: { row: PaymentRow }) {
  const isPayment = row.kind === 'payment';
  return (
    <View style={styles.activityCard}>
      <View style={styles.activityHeader}>
        <View style={styles.activityCopy}>
          <Text style={styles.policyNumber}>{row.policyNumber}</Text>
          <Text style={styles.provider}>{row.provider} · {row.customerName}</Text>
        </View>
        <StatusBadge status={row.status} />
      </View>
      <View style={styles.amountRow}><Text style={styles.amountValue}>{row.currency} {row.amount.toLocaleString()}</Text><Text style={styles.kindLabel}>{isPayment ? 'Payment recorded' : 'Installment balance'}</Text></View>
      <View style={styles.activityDivider} />
      <View style={styles.activityDetails}>
        <Detail label={isPayment ? 'Payment date' : 'Due date'} value={formatDate(isPayment ? row.paidAt : row.dueDate)} />
        {isPayment ? <Detail label="Due date" value={formatDate(row.dueDate)} /> : null}
        <Detail label="Method" value={row.method || '—'} />
        <Detail label="Reference" value={row.reference || '—'} />
      </View>
      {row.notes ? <Text style={styles.notes}>{row.notes}</Text> : null}
    </View>
  );
}

function StatusBadge({ status }: { status: PaymentStatus }) {
  const label = status === 'paid' ? 'PAID' : status === 'overdue' ? 'OVERDUE' : 'DUE';
  const style = status === 'paid' ? styles.statusPaid : status === 'overdue' ? styles.statusOverdue : styles.statusDue;
  const textStyle = status === 'paid' ? styles.statusPaidText : status === 'overdue' ? styles.statusOverdueText : styles.statusDueText;
  return <View style={[styles.statusBadge, style]}><Text style={[styles.statusText, textStyle]}>{label}</Text></View>;
}

function Detail({ label, value }: { label: string; value: string }) {
  return <View style={styles.detailCell}><Text style={styles.detailLabel}>{label}</Text><Text style={styles.detailValue}>{value}</Text></View>;
}

function Field(props: React.ComponentProps<typeof TextInput> & { label: string }) {
  const { label, multiline, ...inputProps } = props;
  return <View style={styles.fieldGroup}><Text style={styles.fieldLabel}>{label}</Text><TextInput {...inputProps} multiline={multiline} textAlignVertical={multiline ? 'top' : 'center'} style={[styles.input, multiline && styles.multilineInput]} placeholderTextColor="#98A2B3" /></View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F6F8FC' },
  content: { width: '100%', maxWidth: 850, alignSelf: 'center', padding: 22, paddingTop: 18, paddingBottom: 42 },
  back: { alignSelf: 'flex-start', paddingVertical: 8, paddingRight: 12, marginBottom: 21 },
  backText: { color: '#2159D1', fontSize: 14, fontWeight: '700' },
  header: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 19 },
  headerCopy: { flex: 1 },
  eyebrow: { color: '#2159D1', fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginBottom: 7 },
  title: { color: '#162033', fontSize: 28, fontWeight: '700' },
  description: { color: '#657187', fontSize: 14, lineHeight: 19, marginTop: 5 },
  addButton: { backgroundColor: '#2159D1', borderRadius: 11, paddingVertical: 11, paddingHorizontal: 14 },
  addButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  successBanner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, backgroundColor: '#EAF7F0', borderColor: '#C9EAD7', borderWidth: 1, paddingHorizontal: 13, paddingVertical: 11, borderRadius: 11, marginBottom: 12 },
  successText: { color: '#1B7044', fontSize: 13, fontWeight: '600', flex: 1 },
  dismissText: { color: '#438260', fontSize: 11, fontWeight: '700' },
  searchBox: { height: 48, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DFE5EF', borderRadius: 12, paddingHorizontal: 13 },
  searchIcon: { color: '#718096', fontSize: 23, lineHeight: 24 },
  searchInput: { flex: 1, height: '100%', color: '#263247', fontSize: 14 },
  clearSearch: { color: '#2159D1', fontSize: 12, fontWeight: '700', paddingVertical: 8 },
  filters: { alignItems: 'center', gap: 7, paddingVertical: 13 },
  filterChip: { borderWidth: 1, borderColor: '#DFE5EF', backgroundColor: '#FFFFFF', borderRadius: 18, paddingVertical: 8, paddingHorizontal: 11 },
  filterChipActive: { borderColor: '#B9C9EA', backgroundColor: '#EDF2FD' },
  filterText: { color: '#657187', fontSize: 11, fontWeight: '600' },
  filterTextActive: { color: '#214FAF' },
  clearFilter: { paddingHorizontal: 4, paddingVertical: 8 },
  clearFilterText: { color: '#2159D1', fontSize: 11, fontWeight: '700' },
  policyChips: { gap: 7, paddingBottom: 10 },
  policyChip: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DFE5EF', borderRadius: 15, paddingVertical: 7, paddingHorizontal: 10 },
  policyChipText: { color: '#475467', fontSize: 11, fontWeight: '600' },
  errorBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, backgroundColor: '#FEF3F2', borderColor: '#F7D5D2', borderWidth: 1, padding: 12, borderRadius: 11, marginBottom: 12 },
  errorText: { color: '#B42318', fontSize: 13, lineHeight: 17, flex: 1 },
  retryText: { color: '#A12D24', fontSize: 12, fontWeight: '700' },
  loadingState: { minHeight: 130, alignItems: 'center', justifyContent: 'center', gap: 10 },
  stateText: { color: '#798497', fontSize: 13, lineHeight: 18, textAlign: 'center' },
  emptyState: { alignItems: 'center', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E9EDF4', borderRadius: 16, padding: 25, marginTop: 4 },
  emptyMark: { width: 46, height: 46, borderRadius: 15, backgroundColor: '#EDF2FD', alignItems: 'center', justifyContent: 'center', marginBottom: 13 },
  emptyMarkText: { color: '#2159D1', fontSize: 13, fontWeight: '800' },
  emptyTitle: { color: '#263247', fontSize: 16, fontWeight: '700', marginBottom: 3 },
  emptyAction: { backgroundColor: '#2159D1', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 15, marginTop: 15 },
  emptyActionText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  resultsLabel: { color: '#8993A5', fontSize: 11, fontWeight: '700', marginBottom: 9 },
  activityCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E9EDF4', borderRadius: 15, padding: 15, marginBottom: 10 },
  activityHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  activityCopy: { flex: 1 },
  policyNumber: { color: '#202B3D', fontSize: 15, fontWeight: '700' },
  provider: { color: '#798497', fontSize: 12, marginTop: 4 },
  amountRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginTop: 14 },
  amountValue: { color: '#162033', fontSize: 18, fontWeight: '700', flexShrink: 1 },
  kindLabel: { color: '#8993A5', fontSize: 11 },
  activityDivider: { height: 1, backgroundColor: '#F0F2F5', marginVertical: 11 },
  activityDetails: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  detailCell: { flexGrow: 1, flexBasis: 110 },
  detailLabel: { color: '#8993A5', fontSize: 10, fontWeight: '600' },
  detailValue: { color: '#475467', fontSize: 12, fontWeight: '600', marginTop: 4 },
  notes: { color: '#8993A5', fontSize: 11, lineHeight: 15, marginTop: 9 },
  statusBadge: { borderRadius: 8, paddingVertical: 5, paddingHorizontal: 8, backgroundColor: '#EEF1F5' },
  statusText: { fontSize: 10, fontWeight: '800' },
  statusPaid: { backgroundColor: '#EAF7F0' }, statusPaidText: { color: '#1B7044' },
  statusDue: { backgroundColor: '#FFF5E6' }, statusDueText: { color: '#9A610C' },
  statusOverdue: { backgroundColor: '#FEF0EF' }, statusOverdueText: { color: '#B5473D' },
  modalRoot: { flex: 1, backgroundColor: '#F6F8FC' },
  modalContent: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 18, paddingBottom: 42 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  modalTitle: { color: '#162033', fontSize: 24, fontWeight: '700' },
  closeButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#E9EDF4', alignItems: 'center', justifyContent: 'center' },
  closeButtonText: { color: '#475467', fontSize: 26, lineHeight: 27 },
  formIntro: { color: '#657187', fontSize: 13, lineHeight: 18, marginBottom: 18 },
  fieldGroup: { gap: 6, marginBottom: 13 },
  fieldLabel: { color: '#344054', fontSize: 13, fontWeight: '600' },
  policyOptions: { gap: 7 },
  policyOption: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E7EF', borderRadius: 11, padding: 11 },
  policyOptionActive: { backgroundColor: '#F2F6FF', borderColor: '#AFC3EA' },
  policyOptionTitle: { color: '#344054', fontSize: 13, fontWeight: '700' },
  policyOptionTitleActive: { color: '#214FAF' },
  policyOptionSubtitle: { color: '#8993A5', fontSize: 11, marginTop: 3 },
  installmentOptions: { gap: 7 },
  installmentOption: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 7, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E7EF', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 11 },
  installmentOptionActive: { backgroundColor: '#F2F6FF', borderColor: '#AFC3EA' },
  installmentOptionDate: { color: '#475467', fontSize: 11, fontWeight: '700' },
  installmentOptionDateActive: { color: '#214FAF' },
  installmentOptionBalance: { color: '#8993A5', fontSize: 10, flex: 1, textAlign: 'right' },
  inlineHint: { color: '#8993A5', fontSize: 12, lineHeight: 17 },
  input: { minHeight: 46, borderWidth: 1, borderColor: '#DCE3ED', borderRadius: 11, backgroundColor: '#FFFFFF', paddingHorizontal: 13, color: '#162033', fontSize: 14 },
  multilineInput: { minHeight: 82, paddingTop: 12 },
  balanceHint: { color: '#657187', fontSize: 11, marginTop: -7, marginBottom: 8 },
  formError: { color: '#B42318', fontSize: 13, lineHeight: 18, marginBottom: 4 },
  formButtons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 9, marginTop: 7 },
  cancelButton: { paddingVertical: 12, paddingHorizontal: 14 },
  cancelText: { color: '#657187', fontSize: 13, fontWeight: '700' },
  submitButton: { minHeight: 45, minWidth: 145, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2159D1', borderRadius: 11, paddingVertical: 11, paddingHorizontal: 15 },
  submitButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  disabledButton: { opacity: 0.65 },
});
