import { useEffect, useState } from 'react';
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

interface Customer {
  _id?: string;
  id?: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  notes?: string;
  archivedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

interface CustomerForm {
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
}

const emptyForm: CustomerForm = { name: '', phone: '', email: '', address: '', notes: '' };

function customerId(customer: Customer): string {
  return customer._id ?? customer.id ?? '';
}

function customerError(error: unknown): string {
  if (error instanceof AxiosError) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    if (error.response?.status === 401) return 'Your session has expired. Sign in again to continue.';
    return error.response ? 'The request could not be completed. Please try again.' : 'Could not reach the server. Check your connection and try again.';
  }
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function validateForm(form: CustomerForm): string {
  const name = form.name.trim();
  const phone = form.phone.trim();
  const email = form.email.trim();
  if (!name) return 'Enter the customer name.';
  if (name.length > 120) return 'Name must be 120 characters or fewer.';
  if (!phone) return 'Enter a phone number.';
  if (phone.length > 30) return 'Phone number must be 30 characters or fewer.';
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return 'Enter a valid email address.';
  if (email.length > 254) return 'Email must be 254 characters or fewer.';
  if (form.address.trim().length > 500) return 'Address must be 500 characters or fewer.';
  if (form.notes.trim().length > 2000) return 'Notes must be 2,000 characters or fewer.';
  return '';
}

export default function CustomersScreen() {
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [success, setSuccess] = useState('');
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [visible, setVisible] = useState(false);
  const [selected, setSelected] = useState<Customer | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<CustomerForm>(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [archivingId, setArchivingId] = useState('');
  const [pendingArchiveId, setPendingArchiveId] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setListError('');
    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      const term = search.trim();
      if (term) params.set('search', term);
      if (includeArchived) params.set('includeArchived', 'true');
      const query = params.toString();
      api.get<{ customers: Customer[] }>(`/customers${query ? `?${query}` : ''}`).then(({ data }) => {
        if (active) setCustomers(data.customers);
      }).catch((error: unknown) => {
        if (active) setListError(customerError(error));
      }).finally(() => {
        if (active) setLoading(false);
      });
    }, termDelay(search));
    return () => { active = false; clearTimeout(timer); };
  }, [includeArchived, refreshVersion, search]);

  function startNewCustomer() {
    setSelected(null);
    setForm(emptyForm);
    setFormError('');
    setEditing(true);
    setVisible(true);
  }

  async function openCustomer(customer: Customer, startEditing = false) {
    const id = customerId(customer);
    if (!id) return;
    setVisible(true);
    setSelected(null);
    setDetailLoading(true);
    setFormError('');
    setEditing(startEditing);
    try {
      const { data } = await api.get<{ customer: Customer }>(`/customers/${id}`);
      setSelected(data.customer);
      setForm(toForm(data.customer));
    } catch (error) {
      setVisible(false);
      setListError(customerError(error));
    } finally {
      setDetailLoading(false);
    }
  }

  function closeModal() {
    if (saving) return;
    setVisible(false);
    setSelected(null);
    setEditing(false);
    setFormError('');
  }

  function updateForm(field: keyof CustomerForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    if (formError) setFormError('');
  }

  async function saveCustomer() {
    const validationError = validateForm(form);
    if (validationError) {
      setFormError(validationError);
      return;
    }
    const body = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
      notes: form.notes.trim(),
    };
    setSaving(true);
    setFormError('');
    try {
      if (selected) {
        const { data } = await api.patch<{ customer: Customer }>(`/customers/${customerId(selected)}`, body);
        setSelected(data.customer);
        setForm(toForm(data.customer));
        setEditing(false);
        setSuccess('Customer details updated.');
      } else {
        await api.post<{ customer: Customer }>('/customers', body);
        setVisible(false);
        setSuccess('Customer added successfully.');
      }
      setRefreshVersion((version) => version + 1);
    } catch (error) {
      setFormError(customerError(error));
    } finally {
      setSaving(false);
    }
  }

  async function setArchived(customer: Customer, archived: boolean) {
    const id = customerId(customer);
    if (!id) return;
    setArchivingId(id);
    setPendingArchiveId('');
    setListError('');
    try {
      await api.post(`/customers/${id}/${archived ? 'archive' : 'restore'}`);
      setSuccess(archived ? 'Customer archived.' : 'Customer restored.');
      setRefreshVersion((version) => version + 1);
    } catch (error) {
      setListError(customerError(error));
    } finally {
      setArchivingId('');
    }
  }

  return (
    <View style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={styles.back} accessibilityRole="button">
          <Text style={styles.backText}>‹  Dashboard</Text>
        </Pressable>
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={styles.eyebrow}>WORKSPACE</Text>
            <Text style={styles.title}>Customers</Text>
            <Text style={styles.description}>Manage customer records and contact details.</Text>
          </View>
          <Pressable onPress={startNewCustomer} style={styles.addButton} accessibilityRole="button">
            <Text style={styles.addButtonText}>＋  Add</Text>
          </Pressable>
        </View>

        {success ? <Pressable onPress={() => setSuccess('')} style={styles.successBanner}><Text style={styles.successText}>✓  {success}</Text><Text style={styles.dismissText}>Dismiss</Text></Pressable> : null}
        <View style={styles.searchBox}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            value={search}
            onChangeText={setSearch}
            style={styles.searchInput}
            placeholder="Search name or phone"
            placeholderTextColor="#98A2B3"
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Search customers by name or phone"
            returnKeyType="search"
          />
          {search ? <Pressable onPress={() => setSearch('')} accessibilityRole="button"><Text style={styles.clearSearch}>Clear</Text></Pressable> : null}
        </View>
        <Pressable onPress={() => setIncludeArchived((value) => !value)} style={styles.archiveFilter} accessibilityRole="checkbox" accessibilityState={{ checked: includeArchived }}>
          <View style={[styles.checkbox, includeArchived && styles.checkboxChecked]}>{includeArchived ? <Text style={styles.checkmark}>✓</Text> : null}</View>
          <Text style={styles.archiveFilterText}>Include archived customers</Text>
        </Pressable>

        {listError ? <View style={styles.errorBanner}><Text style={styles.errorText}>{listError}</Text><Pressable onPress={() => setRefreshVersion((value) => value + 1)}><Text style={styles.retryText}>Retry</Text></Pressable></View> : null}
        {loading ? <View style={styles.loadingState}><ActivityIndicator color="#2159D1" /><Text style={styles.stateText}>Loading customers…</Text></View> : null}
        {!loading && !listError && customers.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyMark}><Text style={styles.emptyMarkText}>CU</Text></View>
            <Text style={styles.emptyTitle}>{search.trim() ? 'No matching customers' : includeArchived ? 'No customers found' : 'No customers yet'}</Text>
            <Text style={styles.stateText}>{search.trim() ? 'Try a different name or phone number.' : 'Add your first customer to start managing their policies.'}</Text>
            {!search.trim() ? <Pressable onPress={startNewCustomer} style={styles.emptyAction}><Text style={styles.emptyActionText}>Add customer</Text></Pressable> : null}
          </View>
        ) : null}
        {!loading ? customers.map((customer) => {
          const id = customerId(customer);
          const archived = Boolean(customer.archivedAt);
          const busy = archivingId === id;
          const confirming = pendingArchiveId === id;
          return (
            <View key={id || `${customer.name}-${customer.phone}`} style={[styles.customerCard, archived && styles.archivedCard]}>
              <Pressable onPress={() => void openCustomer(customer)} style={styles.customerMain} accessibilityRole="button" accessibilityLabel={`View ${customer.name} details`}>
                <View style={[styles.avatar, archived && styles.archivedAvatar]}><Text style={styles.avatarText}>{initials(customer.name)}</Text></View>
                <View style={styles.customerCopy}>
                  <View style={styles.customerTitleRow}><Text style={styles.customerName}>{customer.name}</Text>{archived ? <View style={styles.archivedBadge}><Text style={styles.archivedBadgeText}>ARCHIVED</Text></View> : null}</View>
                  <Text style={styles.customerPhone}>{customer.phone}</Text>
                  {customer.email ? <Text style={styles.customerDetail}>{customer.email}</Text> : null}
                  {customer.address ? <Text style={styles.customerDetail}>{customer.address}</Text> : null}
                </View>
                <Text style={styles.chevron}>›</Text>
              </Pressable>
              <View style={styles.cardActions}>
                <Pressable onPress={() => void openCustomer(customer, true)} style={styles.secondaryAction} accessibilityRole="button"><Text style={styles.secondaryActionText}>Edit</Text></Pressable>
                {archived ? (
                  <Pressable onPress={() => void setArchived(customer, false)} disabled={busy} style={styles.restoreAction} accessibilityRole="button">
                    <Text style={styles.restoreActionText}>{busy ? 'Restoring…' : 'Restore'}</Text>
                  </Pressable>
                ) : confirming ? (
                  <View style={styles.confirmActions}>
                    <Pressable onPress={() => setPendingArchiveId('')} style={styles.cancelAction}><Text style={styles.secondaryActionText}>Cancel</Text></Pressable>
                    <Pressable onPress={() => void setArchived(customer, true)} disabled={busy} style={styles.archiveConfirm}><Text style={styles.archiveConfirmText}>{busy ? 'Archiving…' : 'Confirm archive'}</Text></Pressable>
                  </View>
                ) : (
                  <Pressable onPress={() => setPendingArchiveId(id)} style={styles.archiveAction} accessibilityRole="button"><Text style={styles.archiveActionText}>Archive</Text></Pressable>
                )}
              </View>
            </View>
          );
        }) : null}
      </ScrollView>

      <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={closeModal}>
        <KeyboardAvoidingView style={styles.modalRoot} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderCopy}>
                <Text style={styles.eyebrow}>{selected ? 'CUSTOMER RECORD' : 'NEW RECORD'}</Text>
                <Text style={styles.modalTitle}>{selected ? editing ? 'Edit customer' : 'Customer details' : 'Add customer'}</Text>
              </View>
              <Pressable onPress={closeModal} disabled={saving} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="Close">
                <Text style={styles.closeButtonText}>×</Text>
              </Pressable>
            </View>

            {detailLoading ? <View style={styles.loadingState}><ActivityIndicator color="#2159D1" /><Text style={styles.stateText}>Loading customer details…</Text></View> : null}
            {!detailLoading && selected && !editing ? (
              <View style={styles.detailPanel}>
                <Detail label="Full name" value={selected.name} />
                <Detail label="Phone" value={selected.phone} />
                <Detail label="Email" value={selected.email} />
                <Detail label="Address" value={selected.address} />
                <Detail label="Notes" value={selected.notes} multiline />
                <Detail label="Status" value={selected.archivedAt ? `Archived ${new Date(selected.archivedAt).toLocaleDateString()}` : 'Active'} />
                {selected.createdAt ? <Detail label="Added" value={new Date(selected.createdAt).toLocaleString()} /> : null}
                {selected.updatedAt ? <Detail label="Last updated" value={new Date(selected.updatedAt).toLocaleString()} /> : null}
                <Pressable onPress={() => setEditing(true)} style={styles.saveButton} accessibilityRole="button"><Text style={styles.saveButtonText}>Edit customer</Text></Pressable>
              </View>
            ) : null}

            {!detailLoading && editing ? (
              <View style={styles.form}>
                <Field label="Name *" value={form.name} onChangeText={(value) => updateForm('name', value)} placeholder="Customer full name" maxLength={120} autoCapitalize="words" />
                <Field label="Phone *" value={form.phone} onChangeText={(value) => updateForm('phone', value)} placeholder="Phone number" keyboardType="phone-pad" maxLength={30} />
                <Field label="Email" value={form.email} onChangeText={(value) => updateForm('email', value)} placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" maxLength={254} />
                <Field label="Address" value={form.address} onChangeText={(value) => updateForm('address', value)} placeholder="Street, city, postal code" maxLength={500} multiline />
                <Field label="Notes" value={form.notes} onChangeText={(value) => updateForm('notes', value)} placeholder="Additional details" maxLength={2000} multiline />
                {formError ? <Text style={styles.formError} accessibilityRole="alert">{formError}</Text> : null}
                <View style={styles.formButtons}>
                  {selected ? <Pressable onPress={() => { setEditing(false); setForm(toForm(selected)); setFormError(''); }} disabled={saving} style={styles.formCancel}><Text style={styles.formCancelText}>Cancel</Text></Pressable> : null}
                  <Pressable onPress={() => void saveCustomer()} disabled={saving} style={[styles.saveButton, saving && styles.disabledButton]} accessibilityRole="button">
                    {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.saveButtonText}>{selected ? 'Save changes' : 'Add customer'}</Text>}
                  </Pressable>
                </View>
              </View>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function toForm(customer: Customer): CustomerForm {
  return { name: customer.name ?? '', phone: customer.phone ?? '', email: customer.email ?? '', address: customer.address ?? '', notes: customer.notes ?? '' };
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'CU';
}

function Detail({ label, value, multiline = false }: { label: string; value?: string | null; multiline?: boolean }) {
  return <View style={styles.detailRow}><Text style={styles.detailLabel}>{label}</Text><Text style={[styles.detailValue, multiline && styles.detailMultiline]}>{value?.trim() || 'Not provided'}</Text></View>;
}

function Field({ label, multiline = false, ...props }: React.ComponentProps<typeof TextInput> & { label: string; multiline?: boolean }) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput {...props} multiline={multiline} textAlignVertical={multiline ? 'top' : 'center'} style={[styles.input, multiline && styles.multilineInput]} placeholderTextColor="#98A2B3" />
    </View>
  );
}

function termDelay(value: string): number {
  return value.trim() ? 250 : 0;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F6F8FC' },
  content: { width: '100%', maxWidth: 850, alignSelf: 'center', padding: 22, paddingTop: 18, paddingBottom: 42 },
  back: { alignSelf: 'flex-start', paddingVertical: 8, paddingRight: 12, marginTop: 4, marginBottom: 21 },
  backText: { color: '#2159D1', fontSize: 14, fontWeight: '700' },
  header: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 19 },
  headerCopy: { flex: 1, minWidth: 180 },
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
  archiveFilter: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, marginBottom: 4 },
  checkbox: { width: 17, height: 17, borderRadius: 5, borderWidth: 1, borderColor: '#B8C2D1', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  checkboxChecked: { backgroundColor: '#2159D1', borderColor: '#2159D1' },
  checkmark: { color: '#FFFFFF', fontSize: 12, fontWeight: '800', lineHeight: 14 },
  archiveFilterText: { color: '#657187', fontSize: 13 },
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
  customerCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E9EDF4', borderRadius: 15, padding: 13, marginBottom: 10 },
  archivedCard: { backgroundColor: '#FCFCFD', borderColor: '#E4E7EC' },
  customerMain: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#EAF0FD', alignItems: 'center', justifyContent: 'center', marginRight: 11 },
  archivedAvatar: { backgroundColor: '#EEF0F3' },
  avatarText: { color: '#315FB9', fontSize: 13, fontWeight: '800' },
  customerCopy: { flex: 1, minWidth: 0 },
  customerTitleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  customerName: { color: '#202B3D', fontSize: 15, fontWeight: '700', flexShrink: 1 },
  customerPhone: { color: '#475467', fontSize: 13, marginTop: 4 },
  customerDetail: { color: '#8993A5', fontSize: 12, marginTop: 3 },
  chevron: { color: '#9AA5B5', fontSize: 25, marginLeft: 7 },
  archivedBadge: { backgroundColor: '#F2F4F7', paddingHorizontal: 6, paddingVertical: 3, borderRadius: 5 },
  archivedBadgeText: { color: '#667085', fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  cardActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingTop: 11, marginTop: 11, borderTopWidth: 1, borderTopColor: '#F0F2F5' },
  secondaryAction: { paddingVertical: 7, paddingHorizontal: 11, borderRadius: 8, backgroundColor: '#F2F5FB' },
  secondaryActionText: { color: '#345B9F', fontSize: 11, fontWeight: '700' },
  archiveAction: { paddingVertical: 7, paddingHorizontal: 11, borderRadius: 8, backgroundColor: '#FFF4F2' },
  archiveActionText: { color: '#B5473D', fontSize: 11, fontWeight: '700' },
  restoreAction: { paddingVertical: 7, paddingHorizontal: 11, borderRadius: 8, backgroundColor: '#EAF7F0' },
  restoreActionText: { color: '#1B7044', fontSize: 11, fontWeight: '700' },
  confirmActions: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  cancelAction: { paddingVertical: 7, paddingHorizontal: 9 },
  archiveConfirm: { paddingVertical: 7, paddingHorizontal: 10, borderRadius: 8, backgroundColor: '#B5473D' },
  archiveConfirmText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  modalRoot: { flex: 1, backgroundColor: '#F6F8FC' },
  modalContent: { width: '100%', maxWidth: 700, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 18, paddingBottom: 40 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 },
  modalHeaderCopy: { flex: 1 },
  modalTitle: { color: '#162033', fontSize: 24, fontWeight: '700' },
  closeButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#E9EDF4', alignItems: 'center', justifyContent: 'center' },
  closeButtonText: { color: '#475467', fontSize: 26, lineHeight: 27 },
  detailPanel: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E9EDF4', borderRadius: 15, padding: 17 },
  detailRow: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F0F2F5' },
  detailLabel: { color: '#8993A5', fontSize: 11, fontWeight: '700', marginBottom: 5 },
  detailValue: { color: '#263247', fontSize: 14, lineHeight: 19 },
  detailMultiline: { minHeight: 35 },
  form: { gap: 13 },
  fieldGroup: { gap: 6 },
  fieldLabel: { color: '#344054', fontSize: 13, fontWeight: '600' },
  input: { minHeight: 47, borderWidth: 1, borderColor: '#DCE3ED', borderRadius: 11, backgroundColor: '#FFFFFF', paddingHorizontal: 13, color: '#162033', fontSize: 14 },
  multilineInput: { minHeight: 88, paddingTop: 12 },
  formError: { color: '#B42318', fontSize: 13, lineHeight: 18 },
  formButtons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 9, marginTop: 5 },
  formCancel: { paddingVertical: 12, paddingHorizontal: 15 },
  formCancelText: { color: '#657187', fontSize: 13, fontWeight: '700' },
  saveButton: { minHeight: 45, minWidth: 130, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2159D1', borderRadius: 11, paddingVertical: 11, paddingHorizontal: 15, marginTop: 14 },
  saveButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  disabledButton: { opacity: 0.7 },
});
