'use client';
import { PERMISSIONS, PERMISSION_LABELS, type Permission } from '@/lib/auth/permissions';

const GROUPS = [...new Set(PERMISSIONS.map((p) => PERMISSION_LABELS[p].group))];

/** Checkbox matrix for role permissions (mode "role") or per-person overrides (mode "override": inherit / grant / deny). */
export function PermissionChecklist({ value, onChange }: { value: Permission[]; onChange: (v: Permission[]) => void }) {
  return (
    <div className="space-y-4">
      {GROUPS.map((g) => (
        <fieldset key={g}>
          <legend className="field-label">{g}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {PERMISSIONS.filter((p) => PERMISSION_LABELS[p].group === g).map((p) => (
              <label key={p} className="flex cursor-pointer items-center gap-2.5 text-sm">
                <input type="checkbox" className="h-4 w-4 accent-ink" checked={value.includes(p)} onChange={(e) => onChange(e.target.checked ? [...value, p] : value.filter((x) => x !== p))} />
                {PERMISSION_LABELS[p].label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

export function OverrideMatrix({ rolePerms, extra, denied, onChange, allowDeny = true }: {
  rolePerms: Set<string>; extra: Permission[]; denied: Permission[]; allowDeny?: boolean;
  onChange: (extra: Permission[], denied: Permission[]) => void;
}) {
  const state = (p: Permission) => (extra.includes(p) ? 'grant' : denied.includes(p) ? 'deny' : 'inherit');
  const setState = (p: Permission, s: string) => {
    const e = extra.filter((x) => x !== p); const d = denied.filter((x) => x !== p);
    onChange(s === 'grant' ? [...e, p] : e, s === 'deny' ? [...d, p] : d);
  };
  return (
    <div className="space-y-4">
      {GROUPS.map((g) => (
        <fieldset key={g}>
          <legend className="field-label">{g}</legend>
          <div className="divide-y divide-stone-100 border border-stone-200">
            {PERMISSIONS.filter((p) => PERMISSION_LABELS[p].group === g).map((p) => (
              <div key={p} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                <span>{PERMISSION_LABELS[p].label}<span className="ml-2 text-xs text-stone-500">{rolePerms.has(p) ? 'in role' : 'not in role'}</span></span>
                <select aria-label={`${PERMISSION_LABELS[p].label} override`} className="field-input !w-auto !py-1.5 text-xs" value={state(p)} onChange={(e) => setState(p, e.target.value)}>
                  <option value="inherit">Use role</option><option value="grant">Always allow</option>{allowDeny && <option value="deny">Always deny</option>}
                </select>
              </div>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
