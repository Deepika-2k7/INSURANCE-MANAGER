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

type BillingFrequency = 'monthly' | 'quarterly' | 'semiannual' | 'annual';
type InstallmentStatus = 'paid' | 'due' | 'overdue';

interface Customer {
  _id?: string;
  id?: string;
  name: string;
  phone: string;
}

interface Policy {
  _id?: string;
  id?: string;
  customerId: string | { _id?: string; id?: string };
  provider: string;
  type: string;
  policyNumber: string;
  premiumAmount: number;
  currency: string;
  billingFrequency: BillingFrequency;
  startDate: string;
  endDate?: string | null;
  isActive: boolean;
}

interface Installment {
  dueDate: string;
  premiumAmount: number;
  paidAmount: number;
  status: InstallmentStatus;
}

interface Billing {
  status: InstallmentStatus;
  nextDueDate: string | null;
  installments: Installment[];
}

interface Payment {
  _id?: string;
  id?: string;
  dueDate: string;
  amount: number;
  paidAt: string;
  method?: string;
  reference?: string;
  notes?: string;
}

interface PolicyListItem extends Policy {
  billing: Billing | null;
}

interface PolicyForm {
  customerId: string;
  provider: string;
  type: string;
  policyNumber: string;
  premiumAmount: string;
  currency: string;
  billingFrequency: BillingFrequency;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

type ModalMode = 'details' | 'form' | 'customerPicker' | null;
type PickerPurpose = 'filter' | 'form';

const emptyForm: PolicyForm = {
  customerId: '', provider: '', type: '', policyNumber: '', premiumAmount: '', currency: 'INR',
  billingFrequency: 'monthly', startDate: '', endDate: '', isActive: true,
};
const frequencies: BillingFrequency[] = ['monthly', 'quarterly', 'semiannual', 'annual'];

function idOf(value: string | { _id?: string; id?: string } | undefined): string {
  if (!value) return '';
  return typeof value === 'string' ? value : value._id ?? value.id ?? '';
}

function policyId(policy: Policy): string {
  return policy._id ?? policy.id ?? '';
}

function customerId(customer: Customer): string {
  return customer._id ?? customer.id ?? '';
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

function dateInput(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

function formatDate(value?: string | null): string {
  if (!value) return 'Not set';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateForm(form: PolicyForm, needsCustomer: boolean): string {
  if (needsCustomer && !form.customerId) return 'Choose a customer for this policy.';
  if (!form.provider.trim()) return 'Enter the insurance provider.';
  if (form.provider.trim().length > 120) return 'Provider must be 120 characters or fewer.';
  if (!form.type.trim()) return 'Enter the policy type.';
  if (form.type.trim().length > 120) return 'Policy type must be 120 characters or fewer.';
  if (!form.policyNumber.trim()) return 'Enter the policy number.';
  if (form.policyNumber.trim().length > 100) return 'Policy number must be 100 characters or fewer.';
  const premium = Number(form.premiumAmount);
  if (!form.premiumAmount.trim() || !Number.isFinite(premium) || premium <= 0) return 'Enter a premium amount greater than zero.';
  if (!/^[A-Za-z]{3}$/.test(form.currency.trim())) return 'Currency must be a three-letter code, such as INR.';
  if (!frequencies.includes(form.billingFrequency)) return 'Choose a valid billing frequency.';
  if (!validDate(form.startDate)) return 'Enter a valid start date in YYYY-MM-DD format.';
  if (form.endDate && !validDate(form.endDate)) return 'Enter a valid end date in YYYY-MM-DD format.';
  if (form.endDate && form.endDate < form.startDate) return 'End date must be on or after the start date.';
  return '';
}

function toForm(policy: Policy): PolicyForm {
  return {
    customerId: idOf(policy.customerId),
    provider: policy.provider ?? '',
    type: policy.type ?? '',
    policyNumber: policy.policyNumber ?? '',
    premiumAmount: String(policy.premiumAmount ?? ''),
    currency: policy.currency ?? 'INR',
    billingFrequency: policy.billingFrequency ?? 'monthly',
    startDate: dateInput(policy.startDate),
    endDate: dateInput(policy.endDate),
    isActive: policy.isActive ?? true,
  };
}

function billingStatusLabel(status?: InstallmentStatus): string {
  if (status === 'paid') return 'Paid';
  if (status === 'overdue') return 'Overdue';
  if (status === 'due') return 'Due';
  return 'Billing unavailable';
}

export default function PoliciesScreen() {
  const router = useRouter();
  const [policies, setPolicies] = useState<PolicyListItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [search, setSearch] = useState('');
  const [filterCustomerId, setFilterCustomerId] = useState('');
  const [filterProvider, setFilterProvider] = useState('');
  const [filterType, setFilterType] = useState('');
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [success, setSuccess] = useState('');
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [pickerPurpose, setPickerPurpose] = useState<PickerPurpose>('filter');
  const [pickerTarget, setPickerTarget] = useState<'customer' | 'provider' | 'type'>('customer');
  const [selectedPolicy, setSelectedPolicy] = useState<PolicyListItem | null>(null);
  const [selectedBilling, setSelectedBilling] = useState<Billing | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [form, setForm] = useState<PolicyForm>(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setListError('');
    const params = new URLSearchParams();
    if (filterCustomerId) params.set('customerId', filterCustomerId);
    const query = params.toString();
    Promise.all([
      api.get<{ policies: Policy[] }>(`/policies${query ? `?${query}` : ''}`),
      api.get<{ customers: Customer[] }>('/customers'),
    ]).then(async ([policyResponse, customerResponse]) => {
      const customerNames = new Map(customerResponse.data.customers.map((customer) => [customerId(customer), customer.name]));
      const withBilling = await Promise.all(policyResponse.data.policies.map(async (policy): Promise<PolicyListItem> => {
        const id = policyId(policy);
        let billing: Billing | null = null;
        if (id) {
          try {
            const response = await api.get<Billing>(`/policies/${id}/billing`);
            billing = response.data;
          } catch {
            billing = null;
          }
        }
        const customerName = customerNames.get(idOf(policy.customerId));
        return { ...policy, customerName, billing } as PolicyListItem & { customerName?: string };
      }));
      if (active) {
        setPolicies(withBilling);
        setCustomers(customerResponse.data.customers);
      }
    }).catch((error: unknown) => {
      if (active) setListError(apiError(error));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [filterCustomerId, refreshVersion]);

  const customerNames = useMemo(() => new Map(customers.map((customer) => [customerId(customer), customer.name])), [customers]);
  const filteredPolicies = useMemo(() => {
    const term = search.trim().toLowerCase();
    return policies.filter((policy) => {
      const customerName = customerNames.get(idOf(policy.customerId)) ?? '';
      const searchMatch = !term || [policy.policyNumber, policy.provider, policy.type, customerName].some((value) => value.toLowerCase().includes(term));
      return searchMatch && (!filterProvider || policy.provider === filterProvider) && (!filterType || policy.type === filterType);
    });
  }, [customerNames, filterProvider, filterType, policies, search]);

  const providers = useMemo(() => [...new Set(policies.map((policy) => policy.provider).filter(Boolean))].sort(), [policies]);
  const policyTypes = useMemo(() => [...new Set(policies.map((policy) => policy.type).filter(Boolean))].sort(), [policies]);

  async function openDetails(policy: PolicyListItem) {
    const id = policyId(policy);
    if (!id) return;
    setSelectedPolicy(policy);
    setSelectedBilling(null);
    setPayments([]);
    setDetailLoading(true);
    setModalMode('details');
    try {
      const [policyResponse, billingResponse, paymentsResponse] = await Promise.all([
        api.get<{ policy: Policy }>(`/policies/${id}`),
        api.get<Billing>(`/policies/${id}/billing`),
        api.get<{ payments: Payment[] }>(`/policies/${id}/payments`),
      ]);
      setSelectedPolicy({ ...policyResponse.data.policy, billing: billingResponse.data });
      setSelectedBilling(billingResponse.data);
      setPayments(paymentsResponse.data.payments);
    } catch (error) {
      setModalMode(null);
      setListError(apiError(error));
    } finally {
      setDetailLoading(false);
    }
  }

  function startCreate() {
    setSelectedPolicy(null);
    setForm({ ...emptyForm, customerId: filterCustomerId });
    setFormError('');
    setModalMode('form');
  }

  function startEdit() {
    if (!selectedPolicy) return;
    setForm(toForm(selectedPolicy));
    setFormError('');
    setModalMode('form');
  }

  function closeModal() {
    if (saving) return;
    if (modalMode === 'customerPicker' && pickerPurpose === 'form') {
      setModalMode('form');
      return;
    }
    setModalMode(null);
    setFormError('');
  }

  async function savePolicy() {
    const validation = validateForm(form, !selectedPolicy);
    if (validation) {
      setFormError(validation);
      return;
    }
    const body = {
      ...(selectedPolicy ? {} : { customerId: form.customerId }),
      provider: form.provider.trim(),
      type: form.type.trim(),
      policyNumber: form.policyNumber.trim(),
      premiumAmount: Number(form.premiumAmount),
      currency: form.currency.trim().toUpperCase(),
      billingFrequency: form.billingFrequency,
      startDate: form.startDate,
      endDate: form.endDate || null,
      isActive: form.isActive,
    };
    setSaving(true);
    setFormError('');
    try {
      if (selectedPolicy) {
        const id = policyId(selectedPolicy);
        const { data } = await api.patch<{ policy: Policy }>(`/policies/${id}`, body);
        await openDetails({ ...data.policy, billing: null });
        setSuccess('Policy details updated.');
      } else {
        await api.post<{ policy: Policy }>('/policies', body);
        setModalMode(null);
        setSuccess('Policy created successfully.');
      }
      setRefreshVersion((value) => value + 1);
    } catch (error) {
      setFormError(apiError(error));
    } finally {
      setSaving(false);
    }
  }

  function chooseCustomer(customer: Customer) {
    if (pickerPurpose === 'form') {
      setForm((current) => ({ ...current, customerId: customerId(customer) }));
      setModalMode('form');
    } else {
      setFilterCustomerId(customerId(customer));
      setFilterProvider('');
      setFilterType('');
      setModalMode(null);
    }
  }

  function openCustomerPicker(purpose: PickerPurpose) {
    setPickerPurpose(purpose);
    setPickerTarget('customer');
    setModalMode('customerPicker');
  }

  function openFilterPicker(target: 'provider' | 'type') {
    setPickerTarget(target);
    setPickerPurpose('filter');
    setModalMode('customerPicker');
  }

  const selectedCustomerName = customers.find((customer) => customerId(customer) === filterCustomerId)?.name;
  const formCustomerName = customers.find((customer) => customerId(customer) === form.customerId)?.name;
  const modalVisible = modalMode !== null;

  return (
    <View style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={styles.back}><Text style={styles.backText}>‹  Dashboard</Text></Pressable>
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={styles.eyebrow}>WORKSPACE</Text>
            <Text style={styles.title}>Policies</Text>
            <Text style={styles.description}>Coverage, billing schedules and payment history.</Text>
          </View>
          <Pressable onPress={startCreate} style={styles.addButton} accessibilityRole="button"><Text style={styles.addButtonText}>＋  Add</Text></Pressable>
        </View>

        {success ? <Pressable onPress={() => setSuccess('')} style={styles.successBanner}><Text style={styles.successText}>✓  {success}</Text><Text style={styles.dismissText}>Dismiss</Text></Pressable> : null}
        <View style={styles.searchBox}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput value={search} onChangeText={setSearch} style={styles.searchInput} placeholder="Search policy, provider or customer" placeholderTextColor="#98A2B3" autoCapitalize="none" autoCorrect={false} accessibilityLabel="Search policies" />
          {search ? <Pressable onPress={() => setSearch('')}><Text style={styles.clearSearch}>Clear</Text></Pressable> : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          <FilterChip label={selectedCustomerName ?? 'All customers'} active={Boolean(filterCustomerId)} onPress={() => openCustomerPicker('filter')} />
          <FilterChip label={filterProvider || 'All providers'} active={Boolean(filterProvider)} onPress={() => openFilterPicker('provider')} />
          <FilterChip label={filterType || 'All types'} active={Boolean(filterType)} onPress={() => openFilterPicker('type')} />
          {filterCustomerId || filterProvider || filterType ? <Pressable onPress={() => { setFilterCustomerId(''); setFilterProvider(''); setFilterType(''); }} style={styles.clearFilters}><Text style={styles.clearFiltersText}>Reset</Text></Pressable> : null}
        </ScrollView>

        {listError ? <View style={styles.errorBanner}><Text style={styles.errorText}>{listError}</Text><Pressable onPress={() => setRefreshVersion((value) => value + 1)}><Text style={styles.retryText}>Retry</Text></Pressable></View> : null}
        {loading ? <View style={styles.loadingState}><ActivityIndicator color="#2159D1" /><Text style={styles.stateText}>Loading policies…</Text></View> : null}
        {!loading && !listError && filteredPolicies.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyMark}><Text style={styles.emptyMarkText}>PO</Text></View>
            <Text style={styles.emptyTitle}>{search || filterCustomerId || filterProvider || filterType ? 'No matching policies' : 'No policies yet'}</Text>
            <Text style={styles.stateText}>{search || filterCustomerId || filterProvider || filterType ? 'Try another search or clear one of the filters.' : 'Create a policy and link it to an existing customer.'}</Text>
            {!search && !filterCustomerId && !filterProvider && !filterType ? <Pressable onPress={startCreate} style={styles.emptyAction}><Text style={styles.emptyActionText}>Add policy</Text></Pressable> : null}
          </View>
        ) : null}
        {!loading ? filteredPolicies.map((policy) => {
          const status = policy.billing?.status;
          const customerName = customerNames.get(idOf(policy.customerId)) ?? 'Customer';
          return (
            <Pressable key={policyId(policy)} onPress={() => void openDetails(policy)} style={styles.policyCard} accessibilityRole="button" accessibilityLabel={`View policy ${policy.policyNumber}`}>
              <View style={styles.policyTop}>
                <View style={styles.policyCopy}>
                  <Text style={styles.policyNumber}>{policy.policyNumber}</Text>
                  <Text style={styles.provider}>{policy.provider} · {policy.type}</Text>
                  <Text style={styles.customerName}>{customerName}</Text>
                </View>
                <StatusBadge status={status} active={policy.isActive} />
              </View>
              <View style={styles.policyDivider} />
              <View style={styles.policyInfoRow}>
                <View><Text style={styles.infoLabel}>Premium</Text><Text style={styles.infoValue}>{policy.currency} {policy.premiumAmount.toLocaleString()} / {policy.billingFrequency}</Text></View>
                <View style={styles.dueInfo}><Text style={styles.infoLabel}>Next due</Text><Text style={styles.infoValue}>{formatDate(policy.billing?.nextDueDate)}</Text></View>
              </View>
            </Pressable>
          );
        }) : null}
      </ScrollView>

      <Modal visible={modalVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={closeModal}>
        <KeyboardAvoidingView style={styles.modalRoot} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderCopy}>
                <Text style={styles.eyebrow}>{modalMode === 'details' ? 'POLICY RECORD' : modalMode === 'customerPicker' ? 'CHOOSE CUSTOMER' : selectedPolicy ? 'EDIT RECORD' : 'NEW RECORD'}</Text>
                <Text style={styles.modalTitle}>{modalMode === 'details' ? 'Policy details' : modalMode === 'customerPicker' ? pickerTarget === 'provider' ? 'Filter provider' : pickerTarget === 'type' ? 'Filter policy type' : 'Select customer' : selectedPolicy ? 'Edit policy' : 'Create policy'}</Text>
              </View>
              <Pressable onPress={closeModal} disabled={saving} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="Close"><Text style={styles.closeButtonText}>×</Text></Pressable>
            </View>

            {modalMode === 'details' ? (
              detailLoading ? <View style={styles.loadingState}><ActivityIndicator color="#2159D1" /><Text style={styles.stateText}>Loading policy and billing details…</Text></View> : selectedPolicy ? (
                <View style={styles.detailsStack}>
                  <View style={styles.detailPanel}>
                    <View style={styles.detailTitleRow}><Text style={styles.sectionHeading}>Policy information</Text><StatusBadge status={selectedBilling?.status} active={selectedPolicy.isActive} /></View>
                    <Detail label="Policy number" value={selectedPolicy.policyNumber} />
                    <Detail label="Customer" value={customerNames.get(idOf(selectedPolicy.customerId)) ?? 'Customer'} />
                    <Detail label="Provider" value={selectedPolicy.provider} />
                    <Detail label="Policy type" value={selectedPolicy.type} />
                    <Detail label="Premium amount" value={`${selectedPolicy.currency} ${selectedPolicy.premiumAmount.toLocaleString()}`} />
                    <Detail label="Billing frequency" value={selectedPolicy.billingFrequency} />
                    <Detail label="Start date" value={formatDate(selectedPolicy.startDate)} />
                    <Detail label="End date" value={formatDate(selectedPolicy.endDate)} />
                    <Detail label="Next due date" value={formatDate(selectedBilling?.nextDueDate)} />
                    <Pressable onPress={startEdit} style={styles.primaryButton}><Text style={styles.primaryButtonText}>Edit policy</Text></Pressable>
                  </View>
                  <View style={styles.detailPanel}>
                    <Text style={styles.sectionHeading}>Installment status</Text>
                    {selectedBilling?.installments.length ? selectedBilling.installments.map((installment) => (
                      <View key={installment.dueDate} style={styles.installmentRow}>
                        <View style={styles.installmentCopy}><Text style={styles.installmentDate}>{formatDate(installment.dueDate)}</Text><Text style={styles.installmentAmount}>Paid {selectedPolicy.currency} {installment.paidAmount.toLocaleString()} of {installment.premiumAmount.toLocaleString()}</Text></View>
                        <StatusBadge status={installment.status} />
                      </View>
                    )) : <Text style={styles.stateText}>No installment schedule is available.</Text>}
                  </View>
                  <View style={styles.detailPanel}>
                    <Text style={styles.sectionHeading}>Payment history</Text>
                    {payments.length ? payments.map((payment) => (
                      <View key={payment._id ?? payment.id ?? `${payment.dueDate}-${payment.paidAt}-${payment.amount}`} style={styles.paymentRow}>
                        <View style={styles.paymentCopy}><Text style={styles.installmentDate}>{selectedPolicy.currency} {payment.amount.toLocaleString()}</Text><Text style={styles.installmentAmount}>Paid {formatDate(payment.paidAt)} · Due {formatDate(payment.dueDate)}</Text>{payment.method || payment.reference ? <Text style={styles.paymentMeta}>{[payment.method, payment.reference ? `Ref: ${payment.reference}` : undefined].filter(Boolean).join(' · ')}</Text> : null}</View>
                        <View style={styles.paidBadge}><Text style={styles.paidBadgeText}>PAID</Text></View>
                      </View>
                    )) : <Text style={styles.stateText}>No payments have been recorded for this policy.</Text>}
                  </View>
                </View>
              ) : null
            ) : null}

            {modalMode === 'form' ? (
              <View style={styles.form}>
                {!selectedPolicy ? <View style={styles.fieldGroup}><Text style={styles.fieldLabel}>Customer *</Text><Pressable onPress={() => openCustomerPicker('form')} style={styles.selectField}><Text style={[styles.selectValue, !formCustomerName && styles.placeholder]}>{formCustomerName ?? 'Select an existing customer'}</Text><Text style={styles.selectArrow}>⌄</Text></Pressable></View> : null}
                <Field label="Provider *" value={form.provider} onChangeText={(value) => setForm((current) => ({ ...current, provider: value }))} placeholder="Insurance provider" maxLength={120} />
                <Field label="Policy type *" value={form.type} onChangeText={(value) => setForm((current) => ({ ...current, type: value }))} placeholder="Health, life, motor…" maxLength={120} />
                <Field label="Policy number *" value={form.policyNumber} onChangeText={(value) => setForm((current) => ({ ...current, policyNumber: value }))} placeholder="Policy number" maxLength={100} autoCapitalize="characters" />
                <View style={styles.fieldGroup}><Text style={styles.fieldLabel}>Premium amount *</Text><TextInput value={form.premiumAmount} onChangeText={(value) => setForm((current) => ({ ...current, premiumAmount: value }))} style={styles.input} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor="#98A2B3" /></View>
                <View style={styles.fieldGroup}><Text style={styles.fieldLabel}>Currency *</Text><TextInput value={form.currency} onChangeText={(value) => setForm((current) => ({ ...current, currency: value.toUpperCase().slice(0, 3) }))} style={styles.input} autoCapitalize="characters" maxLength={3} placeholder="INR" placeholderTextColor="#98A2B3" /></View>
                <View style={styles.fieldGroup}><Text style={styles.fieldLabel}>Billing frequency *</Text><View style={styles.frequencyOptions}>{frequencies.map((frequency) => <Pressable key={frequency} onPress={() => setForm((current) => ({ ...current, billingFrequency: frequency }))} style={[styles.frequencyChip, form.billingFrequency === frequency && styles.frequencyChipActive]}><Text style={[styles.frequencyText, form.billingFrequency === frequency && styles.frequencyTextActive]}>{frequency}</Text></Pressable>)}</View></View>
                <Field label="Start date * (YYYY-MM-DD)" value={form.startDate} onChangeText={(value) => setForm((current) => ({ ...current, startDate: value }))} placeholder="2026-01-31" maxLength={10} />
                <Field label="End date (optional, YYYY-MM-DD)" value={form.endDate} onChangeText={(value) => setForm((current) => ({ ...current, endDate: value }))} placeholder="2027-01-31" maxLength={10} />
                {selectedPolicy ? <Pressable onPress={() => setForm((current) => ({ ...current, isActive: !current.isActive }))} style={styles.activeToggle}><View style={[styles.checkbox, form.isActive && styles.checkboxChecked]}>{form.isActive ? <Text style={styles.checkmark}>✓</Text> : null}</View><Text style={styles.activeToggleText}>Policy is active</Text></Pressable> : null}
                {formError ? <Text style={styles.formError} accessibilityRole="alert">{formError}</Text> : null}
                <View style={styles.formButtons}><Pressable onPress={closeModal} disabled={saving} style={styles.cancelButton}><Text style={styles.cancelText}>Cancel</Text></Pressable><Pressable onPress={() => void savePolicy()} disabled={saving} style={[styles.primaryButton, saving && styles.disabledButton]}>{saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryButtonText}>{selectedPolicy ? 'Save changes' : 'Create policy'}</Text>}</Pressable></View>
              </View>
            ) : null}

            {modalMode === 'customerPicker' ? (
              <View style={styles.pickerList}>
                {pickerTarget === 'customer' ? <PickerRow title="All customers" subtitle="Remove customer filter" onPress={() => { if (pickerPurpose === 'filter') { setFilterCustomerId(''); setModalMode(null); } }} selected={!filterCustomerId && pickerPurpose === 'filter'} /> : null}
                {pickerTarget === 'provider' ? <PickerRow title="All providers" subtitle="Remove provider filter" onPress={() => { setFilterProvider(''); setModalMode(null); }} selected={!filterProvider} /> : null}
                {pickerTarget === 'type' ? <PickerRow title="All policy types" subtitle="Remove type filter" onPress={() => { setFilterType(''); setModalMode(null); }} selected={!filterType} /> : null}
                {pickerTarget === 'customer' ? customers.map((customer) => <PickerRow key={customerId(customer)} title={customer.name} subtitle={customer.phone} selected={pickerPurpose === 'form' ? form.customerId === customerId(customer) : filterCustomerId === customerId(customer)} onPress={() => chooseCustomer(customer)} />) : null}
                {pickerTarget === 'provider' ? providers.map((provider) => <PickerRow key={provider} title={provider} selected={filterProvider === provider} onPress={() => { setFilterProvider(provider); setModalMode(null); }} />) : null}
                {pickerTarget === 'type' ? policyTypes.map((type) => <PickerRow key={type} title={type} selected={filterType === type} onPress={() => { setFilterType(type); setModalMode(null); }} />) : null}
                {pickerTarget === 'customer' && customers.length === 0 ? <Text style={styles.stateText}>No active customers are available. Add a customer before creating a policy.</Text> : null}
              </View>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} style={[styles.filterChip, active && styles.filterChipActive]}><Text numberOfLines={1} style={[styles.filterText, active && styles.filterTextActive]}>{label}  ⌄</Text></Pressable>;
}

function StatusBadge({ status, active = true }: { status?: InstallmentStatus; active?: boolean }) {
  const label = active ? billingStatusLabel(status) : 'Inactive';
  const tone = !active ? 'inactive' : status ?? 'unknown';
  return <View style={[styles.statusBadge, tone === 'paid' && styles.statusPaid, tone === 'due' && styles.statusDue, tone === 'overdue' && styles.statusOverdue, tone === 'inactive' && styles.statusInactive]}><Text style={[styles.statusText, tone === 'paid' && styles.statusPaidText, tone === 'due' && styles.statusDueText, tone === 'overdue' && styles.statusOverdueText, tone === 'inactive' && styles.statusInactiveText]}>{label}</Text></View>;
}

function Detail({ label, value }: { label: string; value: string }) {
  return <View style={styles.detailRow}><Text style={styles.detailLabel}>{label}</Text><Text style={styles.detailValue}>{value}</Text></View>;
}

function PickerRow({ title, subtitle, selected, onPress }: { title: string; subtitle?: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} style={styles.pickerRow}><View style={styles.pickerCopy}><Text style={styles.pickerTitle}>{title}</Text>{subtitle ? <Text style={styles.pickerSubtitle}>{subtitle}</Text> : null}</View><View style={[styles.radio, selected && styles.radioActive]}>{selected ? <View style={styles.radioDot} /> : null}</View></Pressable>;
}

function Field(props: React.ComponentProps<typeof TextInput> & { label: string }) {
  const { label, ...inputProps } = props;
  return <View style={styles.fieldGroup}><Text style={styles.fieldLabel}>{label}</Text><TextInput {...inputProps} style={styles.input} placeholderTextColor="#98A2B3" /></View>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F6F8FC' },
  content: { width: '100%', maxWidth: 870, alignSelf: 'center', padding: 22, paddingTop: 18, paddingBottom: 42 },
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
  filters: { alignItems: 'center', gap: 8, paddingVertical: 13 },
  filterChip: { borderWidth: 1, borderColor: '#DFE5EF', backgroundColor: '#FFFFFF', borderRadius: 18, paddingVertical: 8, paddingHorizontal: 11, maxWidth: 170 },
  filterChipActive: { borderColor: '#B9C9EA', backgroundColor: '#EDF2FD' },
  filterText: { color: '#657187', fontSize: 11, fontWeight: '600' },
  filterTextActive: { color: '#214FAF' },
  clearFilters: { paddingVertical: 8, paddingHorizontal: 4 },
  clearFiltersText: { color: '#2159D1', fontSize: 11, fontWeight: '700' },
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
  policyCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E9EDF4', borderRadius: 15, padding: 15, marginBottom: 10 },
  policyTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 8 },
  policyCopy: { flex: 1, minWidth: 0 },
  policyNumber: { color: '#202B3D', fontSize: 15, fontWeight: '700' },
  provider: { color: '#475467', fontSize: 13, marginTop: 4 },
  customerName: { color: '#8993A5', fontSize: 12, marginTop: 4 },
  policyDivider: { height: 1, backgroundColor: '#F0F2F5', marginVertical: 12 },
  policyInfoRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 },
  dueInfo: { alignItems: 'flex-end' },
  infoLabel: { color: '#8993A5', fontSize: 10, fontWeight: '700', marginBottom: 4 },
  infoValue: { color: '#344054', fontSize: 12, fontWeight: '600' },
  statusBadge: { borderRadius: 8, paddingVertical: 5, paddingHorizontal: 8, backgroundColor: '#EEF1F5' },
  statusText: { color: '#667085', fontSize: 10, fontWeight: '800' },
  statusPaid: { backgroundColor: '#EAF7F0' }, statusPaidText: { color: '#1B7044' },
  statusDue: { backgroundColor: '#FFF5E6' }, statusDueText: { color: '#9A610C' },
  statusOverdue: { backgroundColor: '#FEF0EF' }, statusOverdueText: { color: '#B5473D' },
  statusInactive: { backgroundColor: '#F2F4F7' }, statusInactiveText: { color: '#667085' },
  modalRoot: { flex: 1, backgroundColor: '#F6F8FC' },
  modalContent: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 18, paddingBottom: 42 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 },
  modalHeaderCopy: { flex: 1 },
  modalTitle: { color: '#162033', fontSize: 24, fontWeight: '700' },
  closeButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#E9EDF4', alignItems: 'center', justifyContent: 'center' },
  closeButtonText: { color: '#475467', fontSize: 26, lineHeight: 27 },
  detailsStack: { gap: 12 },
  detailPanel: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E9EDF4', borderRadius: 15, padding: 16 },
  detailTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 5 },
  sectionHeading: { color: '#263247', fontSize: 15, fontWeight: '700', marginBottom: 8 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 14, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#F0F2F5' },
  detailLabel: { color: '#8993A5', fontSize: 12 },
  detailValue: { color: '#263247', fontSize: 12, fontWeight: '600', textAlign: 'right', flexShrink: 1 },
  installmentRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F0F2F5' },
  installmentCopy: { flex: 1 },
  installmentDate: { color: '#344054', fontSize: 13, fontWeight: '700' },
  installmentAmount: { color: '#8993A5', fontSize: 11, marginTop: 4 },
  paymentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F0F2F5' },
  paymentCopy: { flex: 1 },
  paymentMeta: { color: '#8993A5', fontSize: 11, marginTop: 3 },
  paidBadge: { backgroundColor: '#EAF7F0', borderRadius: 7, paddingHorizontal: 7, paddingVertical: 5 },
  paidBadgeText: { color: '#1B7044', fontSize: 9, fontWeight: '800' },
  primaryButton: { minHeight: 43, minWidth: 120, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2159D1', borderRadius: 10, paddingVertical: 11, paddingHorizontal: 15, marginTop: 14 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  form: { gap: 13 },
  fieldGroup: { gap: 6 },
  fieldLabel: { color: '#344054', fontSize: 13, fontWeight: '600' },
  input: { minHeight: 46, borderWidth: 1, borderColor: '#DCE3ED', borderRadius: 11, backgroundColor: '#FFFFFF', paddingHorizontal: 13, color: '#162033', fontSize: 14 },
  selectField: { minHeight: 46, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: '#DCE3ED', borderRadius: 11, backgroundColor: '#FFFFFF', paddingHorizontal: 13 },
  selectValue: { color: '#263247', fontSize: 14 },
  placeholder: { color: '#98A2B3' },
  selectArrow: { color: '#718096', fontSize: 19 },
  frequencyOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  frequencyChip: { borderRadius: 17, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DFE5EF', paddingVertical: 8, paddingHorizontal: 10 },
  frequencyChipActive: { backgroundColor: '#EDF2FD', borderColor: '#B9C9EA' },
  frequencyText: { color: '#657187', fontSize: 11, fontWeight: '600' },
  frequencyTextActive: { color: '#214FAF' },
  activeToggle: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  activeToggleText: { color: '#475467', fontSize: 13 },
  checkbox: { width: 17, height: 17, borderRadius: 5, borderWidth: 1, borderColor: '#B8C2D1', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  checkboxChecked: { backgroundColor: '#2159D1', borderColor: '#2159D1' },
  checkmark: { color: '#FFFFFF', fontSize: 12, fontWeight: '800', lineHeight: 14 },
  formError: { color: '#B42318', fontSize: 13, lineHeight: 18 },
  formButtons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 9, marginTop: 3 },
  cancelButton: { paddingVertical: 12, paddingHorizontal: 14 },
  cancelText: { color: '#657187', fontSize: 13, fontWeight: '700' },
  disabledButton: { opacity: 0.7 },
  pickerList: { gap: 7 },
  pickerRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E9EDF4', borderRadius: 12, padding: 13 },
  pickerCopy: { flex: 1 },
  pickerTitle: { color: '#263247', fontSize: 14, fontWeight: '600' },
  pickerSubtitle: { color: '#8993A5', fontSize: 12, marginTop: 3 },
  radio: { width: 19, height: 19, borderWidth: 1, borderColor: '#B8C2D1', borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  radioActive: { borderColor: '#2159D1' },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#2159D1' },
});
