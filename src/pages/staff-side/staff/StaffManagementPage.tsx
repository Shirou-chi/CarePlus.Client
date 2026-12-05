import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '@/providers/auth-provider'
import { resolveProfilePictureUrl } from '@/services/profileApi'
import { staffApi, type StaffRecord } from '@/services/staffApi'
import { useTheme } from '../../../components/theme/useTheme'
import { Icon } from '../navbar/StaffIcon'
import { StaffNavbar } from '../navbar/StaffNavbar'
import { getStaffRole, StaffSidebar, type StaffRole } from '../navbar/StaffSidebar'
import { StaffDialog } from '../components/StaffDialog'
import { StaffListReset, StaffPagination, useStaffPagination } from '../components/StaffListControls'
import { StaffPageEyebrow } from '../components/StaffPageEyebrow'
import { getProfilePhotoFileName, StaffPhotoCropDialog } from '../components/StaffPhotoCropDialog'
import '../StaffHomePage.css'
import './StaffManagementPage.css'

type StaffRoleFilter = 'All roles' | StaffRole
type StaffStatusFilter = 'All statuses' | 'Active' | 'Inactive' | 'Suspended'
type ModalMode = 'create' | 'edit'

type StaffForm = {
  username: string
  name: string
  email: string
  password: string
  phone: string
  role: StaffRole
  status: 'Active' | 'Inactive' | 'Suspended'
  licenseNumber: string
  specialization: string
  qualification: string
  certification: string
  yearsOfExperience: number | ''
  profilePictureFile: File | null
}

const roleFilters: StaffRoleFilter[] = ['All roles', 'Admin', 'Doctor', 'Pharmacist']
const statusFilters: StaffStatusFilter[] = ['All statuses', 'Active', 'Inactive', 'Suspended']

const emptyForm: StaffForm = {
  username: '',
  name: '',
  email: '',
  password: '',
  phone: '',
  role: 'Doctor',
  status: 'Active',
  licenseNumber: '',
  specialization: '',
  qualification: '',
  certification: '',
  yearsOfExperience: '',
  profilePictureFile: null,
}

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

const doctorPhotoTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
const doctorPhotoMaxBytes = 5 * 1024 * 1024

function roleTone(role: string) {
  if (role === 'Doctor') return 'blue'
  if (role === 'Pharmacist') return 'amber'
  return 'violet'
}

function StaffAvatar({ member }: { member: StaffRecord }) {
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    let objectUrl: string | null = null

    if (member.role !== 'Doctor' || !member.profilePicture) {
      setPhotoUrl(null)
      return () => { cancelled = true }
    }

    void resolveProfilePictureUrl(member.profilePicture).then((url) => {
      if (cancelled) {
        if (url) URL.revokeObjectURL(url)
        return
      }
      objectUrl = url
      setPhotoUrl(url)
    })

    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [member.profilePicture, member.role])

  return <span className={`staff-management-avatar staff-management-avatar--${roleTone(member.role)}`}>{photoUrl ? <img src={photoUrl} alt="" /> : getInitials(member.name || member.username)}</span>
}

export function StaffManagementPage() {
  const navigate = useNavigate()
  const { logout, user } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const [staff, setStaff] = useState<StaffRecord[]>([])
  const [activeNav] = useState('Staff')
  const currentRole = getStaffRole(user?.role)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [roleFilter, setRoleFilter] = useState<StaffRoleFilter>('All roles')
  const [statusFilter, setStatusFilter] = useState<StaffStatusFilter>('All statuses')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [modalMode, setModalMode] = useState<ModalMode | null>(null)
  const [editingStaff, setEditingStaff] = useState<StaffRecord | null>(null)
  const [viewingStaff, setViewingStaff] = useState<StaffRecord | null>(null)
  const [form, setForm] = useState<StaffForm>(emptyForm)
  const [isSaving, setIsSaving] = useState(false)
  const [photoToCrop, setPhotoToCrop] = useState<File | null>(null)

  const announce = (message: string) => {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 3200)
  }

  const loadStaff = async () => {
    setLoading(true)
    setError('')

    try {
      setStaff(await staffApi.retrieveAll())
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : 'Unable to load staff records.'

      if (message.includes('401') || message.toLowerCase().includes('unauthorized') || message.toLowerCase().includes('login first')) {
        await logout()
        navigate('/staff/login', { replace: true })
        return
      }

      setError(message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadStaff()
  }, [])

  const filteredStaff = useMemo(() => {
    const query = searchTerm.trim().toLowerCase()

    const rows = staff.filter((member) => {
      const matchesQuery = !query || `${member.staffId} ${member.name} ${member.username} ${member.email} ${member.phone} ${member.role}`.toLowerCase().includes(query)
      const matchesRole = roleFilter === 'All roles' || member.role === roleFilter
      const matchesStatus = statusFilter === 'All statuses' || member.status === statusFilter
      return matchesQuery && matchesRole && matchesStatus
    })

    return rows
  }, [roleFilter, searchTerm, staff, statusFilter])
  const staffPagination = useStaffPagination(filteredStaff)

  const resetListControls = () => {
    setSearchTerm('')
    setRoleFilter('All roles')
    setStatusFilter('All statuses')
  }

  const activeCount = staff.filter((member) => member.status === 'Active').length
  const doctorCount = staff.filter((member) => member.role === 'Doctor').length
  const pharmacistCount = staff.filter((member) => member.role === 'Pharmacist').length

  const openCreate = () => {
    setEditingStaff(null)
    setForm(emptyForm)
    setPhotoToCrop(null)
    setError('')
    setModalMode('create')
  }

  const openEdit = (member: StaffRecord) => {
    setViewingStaff(null)
    setEditingStaff(member)
    setForm({
      username: member.username,
      name: member.name,
      email: member.email,
      password: '',
      phone: member.phone,
      role: member.role as StaffRole,
      status: member.status as StaffForm['status'],
      licenseNumber: member.licenseNumber ?? '',
      specialization: member.specialization ?? '',
      qualification: member.qualification ?? '',
      certification: member.certification ?? '',
      yearsOfExperience: member.yearsOfExperience ?? '',
      profilePictureFile: null,
    })
    setPhotoToCrop(null)
    setError('')
    setModalMode('edit')
  }

  const openView = (member: StaffRecord) => {
    setError('')
    setViewingStaff(member)
  }

  const closeModal = () => {
    if (!isSaving) {
      setModalMode(null)
      setPhotoToCrop(null)
      setError('')
    }
  }

  const updateField = <K extends keyof StaffForm>(field: K, value: StaffForm[K]) => {
    if (field === 'role' && modalMode === 'edit') return
    setForm((current) => ({ ...current, [field]: value }))
  }

  const handlePhotoSelection = (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0] ?? null
    event.target.value = ''

    if (!selectedFile) return

    if (!doctorPhotoTypes.has(selectedFile.type) || selectedFile.size > doctorPhotoMaxBytes) {
      setError('Use a JPG, PNG, or WebP photo under 5 MB.')
      return
    }

    setError('')
    setPhotoToCrop(selectedFile)
  }

  const submitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSaving) return
    if (form.role !== 'Admin' && (form.yearsOfExperience === '' || !Number.isInteger(Number(form.yearsOfExperience)) || Number(form.yearsOfExperience) < 0 || Number(form.yearsOfExperience) > 80)) {
      setError('Years of experience must be a whole number between 0 and 80.')
      return
    }
    setError('')
    setIsSaving(true)

    try {
      if (modalMode === 'create') {
        const createdStaff = await staffApi.register({
          username: form.username.trim(),
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          role: form.role,
          ...(form.role === 'Doctor' ? {
            licenseNumber: form.licenseNumber.trim(),
            specialization: form.specialization.trim(),
            qualification: form.qualification.trim(),
            yearsOfExperience: Number(form.yearsOfExperience),
          } : {}),
          ...(form.role === 'Pharmacist' ? {
            licenseNumber: form.licenseNumber.trim(),
            qualification: form.qualification.trim(),
            certification: form.certification.trim(),
            yearsOfExperience: Number(form.yearsOfExperience),
          } : {}),
        })
        if (form.role === 'Doctor' && form.profilePictureFile) {
          await staffApi.uploadDoctorPhoto(createdStaff.staffId, form.profilePictureFile)
        }
        announce(form.role === 'Doctor' && form.profilePictureFile ? 'Doctor account and profile picture created.' : 'Staff account created.')
      } else if (editingStaff) {
        await staffApi.update({
          staffId: editingStaff.staffId,
          name: form.name.trim(),
          phone: form.phone.trim(),
          status: form.status,
          ...(editingStaff.role === 'Doctor' ? {
            licenseNumber: form.licenseNumber.trim(),
            specialization: form.specialization.trim(),
            qualification: form.qualification.trim(),
            yearsOfExperience: Number(form.yearsOfExperience),
          } : {}),
          ...(editingStaff.role === 'Pharmacist' ? {
            licenseNumber: form.licenseNumber.trim(),
            qualification: form.qualification.trim(),
            certification: form.certification.trim(),
            yearsOfExperience: Number(form.yearsOfExperience),
          } : {}),
        })
        const isDoctorPhotoUpdate = editingStaff.role === 'Doctor' && form.role === 'Doctor' && Boolean(form.profilePictureFile)
        if (isDoctorPhotoUpdate && form.profilePictureFile) {
          await staffApi.uploadDoctorPhoto(editingStaff.staffId, form.profilePictureFile)
        }
        if (currentRole === 'Admin' && form.password) {
          await staffApi.updatePassword({ staffId: editingStaff.staffId, newPassword: form.password })
          announce(isDoctorPhotoUpdate ? 'Staff account, password, and profile picture updated.' : 'Staff account and password updated.')
        } else {
          announce(isDoctorPhotoUpdate ? 'Staff account and profile picture updated.' : 'Staff account updated.')
        }
      }

      setModalMode(null)
      await loadStaff()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save staff account.')
    } finally {
      setIsSaving(false)
    }
  }

  const canEditDoctorPhoto = form.role === 'Doctor' && (modalMode === 'create' || editingStaff?.role === 'Doctor')

  return (
    <div className="staff-page staff-management-page">
      <StaffSidebar
        activeNav={activeNav}
        announce={announce}
        onClose={() => setSidebarOpen(false)}
        sidebarOpen={sidebarOpen}
      />

      <main className="staff-main">
        <StaffNavbar
          activeNav={activeNav}
          notificationsOpen={notificationsOpen}
          onOpenSidebar={() => setSidebarOpen(true)}
          onSearchChange={setSearchTerm}
          onToggleNotifications={() => setNotificationsOpen((current) => !current)}
          searchTerm={searchTerm}
          selectedRole={currentRole}
          theme={theme}
          toggleTheme={toggleTheme}
        />

        <div className="staff-content staff-management-content">
          <section className="staff-management-hero">
            <div>
              <StaffPageEyebrow label="Administration" />
              <h1>Staff</h1>
              <p className="staff-management-hero__copy">Create accounts, update roles, and manage access status.</p>
            </div>
            <button className="staff-button staff-button--primary" type="button" onClick={openCreate}><Icon name="plus" size={17} /> Add staff</button>
           </section>

          <section aria-label="Staff summary" className="staff-management-summary">
            <article className="staff-management-summary-card staff-management-summary-card--teal"><span><Icon name="staff" size={18} /></span><small>Total staff</small><strong>{staff.length}</strong><em>All clinic accounts</em></article>
            <article className="staff-management-summary-card staff-management-summary-card--blue"><span><Icon name="check" size={18} /></span><small>Active accounts</small><strong>{activeCount}</strong><em>Can access the portal</em></article>
            <article className="staff-management-summary-card staff-management-summary-card--violet"><span><Icon name="shield" size={18} /></span><small>Doctors</small><strong>{doctorCount}</strong><em>Clinical team</em></article>
            <article className="staff-management-summary-card staff-management-summary-card--amber"><span><Icon name="box" size={18} /></span><small>Pharmacists</small><strong>{pharmacistCount}</strong><em>Medicine team</em></article>
          </section>

          <section className="staff-card staff-management-list-card">
            <div className="staff-card__header staff-management-list-card__header">
              <div><p className="staff-card__eyebrow">Staff directory</p><h2>All staff members</h2><span className="staff-management-description">Search accounts and update their clinic access.</span></div>
            </div>

            <div className="staff-management-toolbar">
              <label className="staff-management-search"><Icon name="search" size={16} /><span className="sr-only">Search staff</span><input placeholder="Search name, ID, email, or role" type="search" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} /></label>
              <label className="staff-management-select"><span className="sr-only">Filter by role</span><select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value as StaffRoleFilter)}>{roleFilters.map((filter) => <option key={filter}>{filter}</option>)}</select><Icon name="chevronDown" size={14} /></label>
              <label className="staff-management-select"><span className="sr-only">Filter by status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StaffStatusFilter)}>{statusFilters.map((filter) => <option key={filter}>{filter}</option>)}</select><Icon name="chevronDown" size={14} /></label>
              <StaffListReset onClick={resetListControls} />
              <span className="staff-management-result-count"><strong>{filteredStaff.length}</strong> shown</span>
            </div>

            {error && !modalMode ? <p className="staff-management-alert" role="alert">{error}</p> : null}

            <div className="staff-management-table-wrap">
              {loading ? <div className="staff-management-empty"><Icon name="activity" size={24} /><strong>Loading staff records</strong><span>Fetching the latest clinic accounts.</span></div> : null}
              {!loading && filteredStaff.length > 0 ? (
                <table role="table" className="staff-management-table staff-responsive-table">
                  <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Staff member</th><th role="columnheader" scope="col">Role</th><th role="columnheader" scope="col">Contact</th><th role="columnheader" scope="col">Status</th><th role="columnheader" scope="col"><span className="sr-only">Actions</span></th></tr></thead>
                  <tbody role="rowgroup">
                    {staffPagination.pageItems.map((member) => (
                      <tr role="row" key={member.staffId}>
                        <td role="cell" data-row-title><StaffAvatar member={member} /><span><strong>{member.name || member.username}</strong><small>{member.staffId} · @{member.username}</small></span></td>
                        <td role="cell" data-label="Role"><span className="staff-management-role">{member.role}</span></td>
                        <td role="cell" data-label="Contact"><span className="staff-management-contact"><strong>{member.email}</strong><small>{member.phone || 'No phone number'}</small></span></td>
                        <td role="cell" data-label="Status"><span className={`staff-management-status staff-management-status--${member.status.toLowerCase()}`}><i />{member.status}</span></td>
                        <td role="cell" data-row-actions><div className="staff-management-actions"><button aria-label={`View ${member.name || member.username}`} className="staff-management-view" type="button" onClick={() => openView(member)}><Icon name="eye" size={15} /> View</button><button aria-label={`Edit ${member.name || member.username}`} className="staff-management-edit" type="button" onClick={() => openEdit(member)}><Icon name="edit" size={15} /> Edit</button></div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
              {!loading && filteredStaff.length === 0 ? <div className="staff-management-empty"><Icon name="staff" size={24} /><strong>{staff.length ? 'No staff found' : 'No staff records available'}</strong><span>{staff.length ? 'Try another search or filter.' : 'Create the first staff account to get started.'}</span>{staff.length ? <button type="button" onClick={resetListControls}>Clear filters</button> : null}</div> : null}
            </div>
            {!loading && filteredStaff.length > 0 ? <StaffPagination currentPage={staffPagination.page} pageSize={staffPagination.pageSize} pageCount={staffPagination.pageCount} totalItems={staffPagination.totalItems} onPageChange={staffPagination.setPage} onPageSizeChange={staffPagination.setPageSize} /> : null}
          </section>
        </div>
      </main>

      {viewingStaff ? (
        <StaffDialog
          className="staff-dialog--view"
          closeLabel="Close staff profile"
          closeOnBackdropClick={false}
          eyebrow="Staff profile"
          onClose={() => setViewingStaff(null)}
          title={viewingStaff.name || viewingStaff.username}
          titleId="staff-management-view-title"
        >
            <div className="staff-management-profile-heading"><StaffAvatar member={viewingStaff} /><span><strong>{viewingStaff.role}</strong><small>{viewingStaff.status} account</small></span></div>
            <dl className="staff-detail-grid">
              <div><dt>Staff ID</dt><dd>{viewingStaff.staffId}</dd></div>
              <div><dt>Username</dt><dd>@{viewingStaff.username}</dd></div>
              <div><dt>Email</dt><dd>{viewingStaff.email}</dd></div>
              <div><dt>Phone</dt><dd>{viewingStaff.phone || 'No phone number'}</dd></div>
              <div><dt>Role</dt><dd>{viewingStaff.role}</dd></div>
              <div><dt>Status</dt><dd>{viewingStaff.status}</dd></div>
              {viewingStaff.role === 'Doctor' ? <>
                <div><dt>License number</dt><dd>{viewingStaff.licenseNumber || 'Not provided'}</dd></div>
                <div><dt>Specialization</dt><dd>{viewingStaff.specialization || 'Not provided'}</dd></div>
                <div><dt>Qualification</dt><dd>{viewingStaff.qualification || 'Not provided'}</dd></div>
                <div><dt>Years of experience</dt><dd>{viewingStaff.yearsOfExperience ?? 'Not provided'}</dd></div>
              </> : null}
              {viewingStaff.role === 'Pharmacist' ? <>
                <div><dt>License number</dt><dd>{viewingStaff.licenseNumber || 'Not provided'}</dd></div>
                <div><dt>Qualification</dt><dd>{viewingStaff.qualification || 'Not provided'}</dd></div>
                <div><dt>Certification</dt><dd>{viewingStaff.certification || 'Not provided'}</dd></div>
                <div><dt>Years of experience</dt><dd>{viewingStaff.yearsOfExperience ?? 'Not provided'}</dd></div>
              </> : null}
            </dl>
            <div className="staff-management-dialog__actions"><button className="staff-button staff-button--secondary" type="button" onClick={() => setViewingStaff(null)}>Close</button><button className="staff-button staff-button--primary" type="button" onClick={() => openEdit(viewingStaff)}><Icon name="edit" size={15} /> Edit staff</button></div>
        </StaffDialog>
      ) : null}

      {modalMode ? (
        <StaffDialog
          closeOnBackdropClick={false}
          closeLabel="Close staff form"
          eyebrow={modalMode === 'create' ? 'New account' : 'Staff account'}
          onClose={closeModal}
          title={modalMode === 'create' ? 'Add staff member' : 'Edit staff member'}
          titleId="staff-management-dialog-title"
        >
            <form className="staff-management-form" onSubmit={submitForm}>
              {modalMode === 'create' ? <>
                <label>Username<input autoComplete="username" minLength={3} required value={form.username} onChange={(event) => updateField('username', event.target.value)} /></label>
                <label>Full name<input autoComplete="name" minLength={3} required value={form.name} onChange={(event) => updateField('name', event.target.value)} /></label>
                <label>Email<input autoComplete="email" required type="email" value={form.email} onChange={(event) => updateField('email', event.target.value)} /></label>
                <label>Password<input autoComplete="new-password" minLength={8} required type="password" value={form.password} onChange={(event) => updateField('password', event.target.value)} /></label>
              </> : <>
                <div className="staff-management-readonly"><span>Username</span><strong>{form.username}</strong><small>{form.email}</small></div>
                <label>Full name<input minLength={3} required value={form.name} onChange={(event) => updateField('name', event.target.value)} /></label>
                <label>Phone<input value={form.phone} onChange={(event) => updateField('phone', event.target.value)} /></label>
                {currentRole === 'Admin' ? <label><span>New password <small>(optional)</small></span><input autoComplete="new-password" minLength={8} type="password" value={form.password} onChange={(event) => updateField('password', event.target.value)} /></label> : null}
              </>}
              <div className="staff-management-form-grid">
                <label>Role<select disabled={modalMode === 'edit' || isSaving} value={form.role} onChange={(event) => updateField('role', event.target.value as StaffRole)}><option>Admin</option><option>Doctor</option><option>Pharmacist</option></select></label>
                {modalMode === 'edit' ? <label>Status<select value={form.status} onChange={(event) => updateField('status', event.target.value as StaffForm['status'])}><option>Active</option><option>Inactive</option><option>Suspended</option></select></label> : null}
              </div>
              {canEditDoctorPhoto ? <div className="staff-management-photo-field">
                <div className="staff-management-photo-heading">
                  {modalMode === 'edit' && editingStaff ? <StaffAvatar member={editingStaff} /> : <span className="staff-management-avatar staff-management-avatar--blue">{getInitials(form.name || 'Doctor')}</span>}
                  <span><strong>Doctor profile picture</strong><small>{form.profilePictureFile ? `Selected: ${form.profilePictureFile.name}` : editingStaff?.profilePicture ? 'Choose a new image to replace the current picture.' : 'Add a profile picture for this doctor.'}</small></span>
                </div>
                <input accept="image/jpeg,image/png,image/webp" type="file" onChange={handlePhotoSelection} />
                <small className="staff-management-photo-hint">JPG, PNG, or WebP up to 5 MB.</small>
              </div> : null}
              {form.role !== 'Admin' ? <section className="staff-management-related-fields" aria-label={`${form.role} details`}>
                <p className="staff-management-related-fields__title">{form.role} details</p>
                {form.role === 'Doctor' ? <>
                  <div className="staff-management-form-grid"><label>License number<input required disabled={isSaving} maxLength={50} value={form.licenseNumber} onChange={(event) => updateField('licenseNumber', event.target.value)} /></label><label>Specialization<input required disabled={isSaving} maxLength={100} value={form.specialization} onChange={(event) => updateField('specialization', event.target.value)} /></label></div>
                  <div className="staff-management-form-grid"><label>Qualification<input required disabled={isSaving} maxLength={150} value={form.qualification} onChange={(event) => updateField('qualification', event.target.value)} /></label><label>Years of experience<input disabled={isSaving} max={80} min={0} step={1} required type="number" value={form.yearsOfExperience} onChange={(event) => updateField('yearsOfExperience', event.target.value === '' ? '' : Number(event.target.value))} /></label></div>
                </> : null}
                {form.role === 'Pharmacist' ? <>
                  <div className="staff-management-form-grid"><label>License number<input required disabled={isSaving} maxLength={50} value={form.licenseNumber} onChange={(event) => updateField('licenseNumber', event.target.value)} /></label><label>Qualification<input required disabled={isSaving} maxLength={150} value={form.qualification} onChange={(event) => updateField('qualification', event.target.value)} /></label></div>
                  <div className="staff-management-form-grid"><label>Certification<input disabled={isSaving} maxLength={150} value={form.certification} onChange={(event) => updateField('certification', event.target.value)} /></label><label>Years of experience<input disabled={isSaving} max={80} min={0} step={1} required type="number" value={form.yearsOfExperience} onChange={(event) => updateField('yearsOfExperience', event.target.value === '' ? '' : Number(event.target.value))} /></label></div>
                </> : null}
              </section> : null}
              {error ? <p className="staff-management-alert" role="alert">{error}</p> : null}
              <div className="staff-management-dialog__actions"><button className="staff-button staff-button--secondary" type="button" onClick={closeModal} disabled={isSaving}>Cancel</button><button className="staff-button staff-button--primary" type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : modalMode === 'create' ? 'Create account' : 'Save changes'}</button></div>
            </form>
        </StaffDialog>
      ) : null}

      {photoToCrop ? <StaffPhotoCropDialog
        file={photoToCrop}
        onCancel={() => setPhotoToCrop(null)}
        onComplete={(croppedFile) => {
          updateField('profilePictureFile', croppedFile)
          setPhotoToCrop(null)
          setError('')
        }}
        onError={(message) => {
          setPhotoToCrop(null)
          setError(message)
        }}
        outputFileName={getProfilePhotoFileName('doctor', form.username || editingStaff?.username || 'profile')}
      /> : null}

      {notice ? <div aria-live="polite" className="staff-toast"><span><Icon name="check" size={17} /></span>{notice}</div> : null}
    </div>
  )
}
