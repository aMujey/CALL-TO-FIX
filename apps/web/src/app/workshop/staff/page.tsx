'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Pencil, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { dateTime } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { Alert, Badge, Button, Card, CardHeader, DataTable, ErrorState, Field, Input, Modal, PageHeader, Select, Spinner, StatusBadge, Tabs } from '@/components/ui';

interface StaffRow { id: string; name: string; email: string; mobile: string | null; status: string; lastLoginAt: string | null; roles: { role: { key: string; name: string } }[]; technician: { id: string } | null }
interface Role { id: string; key: string; name: string; permissions: { permissionKey: string }[]; _count: { users: number } }

function StaffForm({ row, roles, onClose, onDone }: { row?: StaffRow; roles: Role[]; onClose: () => void; onDone: (temp?: string) => void }) {
  const [v, setV] = useState({ name: row?.name ?? '', email: row?.email ?? '', mobile: row?.mobile ?? '', roleKeys: row?.roles.map((r) => r.role.key) ?? ['RECEPTIONIST'], status: row?.status ?? 'ACTIVE' });
  const act = useAction();
  const save = async () => {
    const r = await act.run('save', () => row ? api.patch(`/staff/${row.id}`, { name: v.name, mobile: v.mobile, roleKeys: v.roleKeys, status: v.status }) : api.post<{ temporaryPassword?: string }>('/staff', { name: v.name, email: v.email, mobile: v.mobile, roleKeys: v.roleKeys }));
    if (r) onDone((r as { temporaryPassword?: string }).temporaryPassword);
  };
  const staffRoles = roles.filter((r) => r.key !== 'CUSTOMER');
  return (
    <Modal open onClose={onClose} title={row ? `Edit ${row.name}` : 'Add staff member'} footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button loading={act.busy === 'save'} onClick={save}>Save</Button></>}>
      <div className="space-y-4">
        {act.error && <Alert tone="error">{act.error}</Alert>}
        <Field label="Name" required error={act.fieldErrors.name}>{(id) => <Input id={id} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />}</Field>
        {!row && <Field label="Login email" required error={act.fieldErrors.email}>{(id) => <Input id={id} type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />}</Field>}
        <Field label="Mobile" error={act.fieldErrors.mobile}>{(id) => <Input id={id} value={v.mobile} onChange={(e) => setV({ ...v, mobile: e.target.value })} />}</Field>
        <div>
          <div className="mb-1.5 text-sm font-medium text-slate-700">Roles</div>
          <div className="flex flex-wrap gap-2">{staffRoles.map((r) => <button key={r.key} type="button" onClick={() => setV({ ...v, roleKeys: v.roleKeys.includes(r.key) ? v.roleKeys.filter((k) => k !== r.key) : [...v.roleKeys, r.key] })} className={`rounded-full px-3 py-1.5 text-sm ring-1 ${v.roleKeys.includes(r.key) ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white ring-slate-200'}`}>{r.name}</button>)}</div>
          {act.fieldErrors.roleKeys && <p className="mt-1 text-xs text-red-600">{act.fieldErrors.roleKeys}</p>}
          <p className="mt-1 text-xs text-slate-500">To make someone bookable as a technician, add them on the Technicians page.</p>
        </div>
        {row && <Field label="Account status">{(id) => <Select id={id} value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })}><option value="ACTIVE">Active</option><option value="DISABLED">Disabled</option></Select>}</Field>}
      </div>
    </Modal>
  );
}

function RoleEditor({ role, catalogue, onClose, onDone }: { role: Role; catalogue: Record<string, string>; onClose: () => void; onDone: () => void }) {
  const [perms, setPerms] = useState(new Set(role.permissions.map((p) => p.permissionKey)));
  const [name, setName] = useState(role.name);
  const act = useAction();
  const groups = Object.entries(catalogue).reduce<Record<string, [string, string][]>>((g, [k, label]) => { const s = k.split('.')[0]!; (g[s] ??= []).push([k, label]); return g; }, {});
  return (
    <Modal open onClose={onClose} size="lg" title={`Role: ${role.name}`} footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button loading={act.busy === 'save'} onClick={async () => { if (await act.run('save', () => api.put(`/roles/${role.id}`, { name, permissions: [...perms] }))) onDone(); }}>Save role</Button></>}>
      <div className="space-y-4">
        {act.error && <Alert tone="error">{act.error}</Alert>}
        <Field label="Role name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          {Object.entries(groups).map(([g, items]) => (
            <div key={g}><div className="mb-1 text-xs font-semibold uppercase text-slate-500">{g}</div>
              {items.map(([k, label]) => <label key={k} className="flex items-center gap-2 py-0.5 text-sm"><input type="checkbox" checked={perms.has(k)} onChange={(e) => { const n = new Set(perms); if (e.target.checked) n.add(k); else n.delete(k); setPerms(n); }} />{label}</label>)}
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}

export default function StaffPage() {
  const qc = useQueryClient();
  const { me } = useAuth();
  const [tab, setTab] = useState<'staff' | 'roles'>('staff');
  const staffQ = useQuery({ queryKey: ['staff'], queryFn: () => api.get<StaffRow[]>('/staff') });
  const rolesQ = useQuery({ queryKey: ['roles'], queryFn: () => api.get<Role[]>('/roles') });
  const permsQ = useQuery({ queryKey: ['permissions'], queryFn: () => api.get<{ key: string; description: string }[]>('/permissions').then((l) => Object.fromEntries(l.map((p) => [p.key, p.description])) as Record<string, string>) });
  const [edit, setEdit] = useState<StaffRow | 'new' | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [temp, setTemp] = useState<{ name: string; pw: string } | null>(null);
  const act = useAction();
  if (staffQ.isLoading || rolesQ.isLoading) return <Spinner />;
  if (staffQ.error || !staffQ.data || !rolesQ.data) return <ErrorState error={staffQ.error ?? rolesQ.error} retry={() => { staffQ.refetch(); rolesQ.refetch(); }} />;
  return (
    <>
      <PageHeader title="Staff & roles" actions={tab === 'staff' ? <Button onClick={() => setEdit('new')}><Plus className="size-4" /> Add staff</Button> : undefined} />
      {temp && <Alert tone="success" className="mb-4" title={`Temporary password for ${temp.name}`}><code className="rounded bg-white px-1.5 py-0.5 font-mono">{temp.pw}</code> Share it privately. It is shown only once.</Alert>}
      {act.error && <Alert tone="error" className="mb-4">{act.error}</Alert>}
      <div className="mb-4"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'staff', label: 'Staff', count: staffQ.data.length }, { value: 'roles', label: 'Roles & permissions' }]} /></div>
      {tab === 'staff' ? (
        <Card>
          <DataTable rows={staffQ.data} columns={[
            { key: 'n', header: 'Name', cell: (s) => <div><div className="font-medium">{s.name}{s.id === me.id && <span className="ml-1 text-xs text-slate-500">(you)</span>}</div><div className="text-xs text-slate-500">{s.email}</div></div> },
            { key: 'r', header: 'Roles', cell: (s) => <div className="flex flex-wrap gap-1">{s.roles.map((r) => <Badge key={r.role.key} tone="brand">{r.role.name}</Badge>)}{s.technician && <Badge>Technician profile</Badge>}</div> },
            { key: 'l', header: 'Last login', hideSm: true, cell: (s) => <span className="text-xs">{s.lastLoginAt ? dateTime(s.lastLoginAt) : 'Never'}</span> },
            { key: 's', header: 'Status', cell: (s) => <StatusBadge status={s.status} /> },
            { key: 'a', header: '', className: 'text-right', cell: (s) => <div className="flex justify-end gap-1">
              <Button size="sm" variant="ghost" aria-label={`Edit ${s.name}`} onClick={() => setEdit(s)}><Pencil className="size-4" /></Button>
              <Button size="sm" variant="ghost" aria-label={`Reset password for ${s.name}`} loading={act.busy === s.id} onClick={async () => { const r = await act.run(s.id, () => api.post<{ temporaryPassword: string }>(`/staff/${s.id}/reset-password`)); if (r) setTemp({ name: s.name, pw: r.temporaryPassword }); }}><KeyRound className="size-4" /></Button>
            </div> },
          ]} />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rolesQ.data.filter((r) => r.key !== 'CUSTOMER').map((r) => (
            <Card key={r.id}>
              <CardHeader title={r.name} description={`${r._count.users} user${r._count.users === 1 ? '' : 's'} · ${r.permissions.length} permissions`} actions={r.key !== 'OWNER' ? <Button size="sm" variant="ghost" onClick={() => setRole(r)}>Edit</Button> : <Badge>Full access</Badge>} />
            </Card>
          ))}
        </div>
      )}
      {edit && <StaffForm row={edit === 'new' ? undefined : edit} roles={rolesQ.data} onClose={() => setEdit(null)} onDone={(pw) => { const name = edit === 'new' ? 'the new staff member' : edit.name; setEdit(null); qc.invalidateQueries({ queryKey: ['staff'] }); if (pw) setTemp({ name, pw }); }} />}
      {role && permsQ.data && <RoleEditor role={role} catalogue={permsQ.data} onClose={() => setRole(null)} onDone={() => { setRole(null); qc.invalidateQueries({ queryKey: ['roles'] }); }} />}
    </>
  );
}
