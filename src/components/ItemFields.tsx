import { useEffect, useState } from 'react';
import { type CategoryItem, type CategoryItemFormData } from '../store/categoryItemStore';
import useUnitGroupStore, { presetsFor, takesSuffix, withSuffix, type Unit } from '../store/unitGroupStore';
import { normalizeName } from '../utils/normalizeName';
import { itemKind } from '../utils/cartoonKinds';
import CartoonIcon from './CartoonIcon';
import QuantityPicker from './QuantityPicker';
import ValueChipsEditor from './ValueChipsEditor';
import RecurringFields from './RecurringFields';
import { recurringValid, toRecurringInput, type RecurringConfig, type RecurringInput } from '../utils/recurring';

/**
 * Item form: name, how it's measured (unit group), which of the group's units
 * it uses, what to call a count ("pack" instead of "pcs"), its default
 * quantity, and optional item-specific quick values.
 * Flags a duplicate name (case/space-insensitive) before saving.
 */
export default function ItemFields({
  categoryItems, initial, excludeId, submitLabel, onSubmit, onCancel, onDuplicate, card,
}: {
  /** Items already in this category — used for the duplicate check. */
  categoryItems: CategoryItem[];
  initial?: Partial<CategoryItemFormData>;
  /** The item being edited, so it doesn't collide with itself. */
  excludeId?: string;
  submitLabel: string;
  onSubmit: (data: CategoryItemFormData) => Promise<void>;
  onCancel?: () => void;
  /** When given, the duplicate warning offers to use the existing item. */
  onDuplicate?: (existing: CategoryItem) => void;
  /**
   * Editing an item in its list: a yellow EDITING card with the name as its big,
   * editable title, `meta` under it (last purchase), ✕ to close, and "Save <name>".
   */
  card?: { meta?: string };
}) {
  const { groups, loaded, fetchGroups, rememberSuffix, forgetSuffix } = useUnitGroupStore();
  useEffect(() => { if (!loaded) fetchGroups(); }, [loaded, fetchGroups]);

  const [name, setName] = useState(initial?.name ?? '');
  const [groupId, setGroupId] = useState(initial?.unitGroupId ?? '');
  const rawGroup = groups.find((g) => g._id === groupId);
  // Count items can call their pieces something else ("pack"); lowercase, like the server keeps it.
  const [suffix, setSuffix] = useState(initial?.countSuffix ?? '');
  const cleanSuffix = suffix.trim().toLowerCase().replace(/\s+/g, ' ');
  const offersSuffix = takesSuffix(rawGroup);
  const group = rawGroup && { ...rawGroup, units: withSuffix(rawGroup.units, offersSuffix ? cleanSuffix : undefined) };
  // Empty = every unit in the group (matches the server's convention).
  const [allowedIds, setAllowedIds] = useState<string[]>(initial?.allowedUnitIds ?? []);
  const [defaultUnitId, setDefaultUnitId] = useState(initial?.defaultUnitId);
  const [defaultQty, setDefaultQty] = useState(initial?.defaultQuantity);
  // Only units whose quick values differ from the group's are kept here.
  const [overrides, setOverrides] = useState<Record<string, number[]>>(() =>
    Object.fromEntries((initial?.presetOverrides ?? []).map((o) => [o.unitId, o.values]))
  );
  const [saving, setSaving] = useState(false);
  // Editing passes the stored schedule (with its nextDue); the form edits the input shape.
  const storedRecurring = initial?.recurring as RecurringConfig | null | undefined;
  const [recurring, setRecurring] = useState<RecurringInput | null>(() => toRecurringInput(storedRecurring ?? undefined));

  const allowedUnits: Unit[] = group
    ? (allowedIds.length > 0 ? group.units.filter((u) => allowedIds.includes(u._id)) : group.units)
    : [];
  const effectiveOverrides = Object.entries(overrides)
    .map(([unitId, values]) => ({ unitId, values }))
    .filter((o) => allowedUnits.some((u) => u._id === o.unitId));
  const setQuickValues = (unit: Unit, values: number[]) =>
    setOverrides((o) => {
      const rest = { ...o };
      delete rest[unit._id];
      const same = values.length === unit.presets.length && values.every((v, i) => v === unit.presets[i]);
      return same ? rest : { ...rest, [unit._id]: values };
    });
  const presetsOf = (u: Unit) => presetsFor({ presetOverrides: effectiveOverrides }, u);

  const key = normalizeName(name);
  const duplicate = key
    ? categoryItems.find((i) => i._id !== excludeId && normalizeName(i.name) === key)
    : undefined;
  const canSave = !!name.trim() && !duplicate && !saving && recurringValid(recurring);

  const pickGroup = (id: string) => {
    setGroupId(id);
    setSuffix('');
    setAllowedIds([]);
    setOverrides({});
    const first = groups.find((g) => g._id === id)?.units[0];
    setDefaultUnitId(first?._id);
  };

  const toggleUnit = (unitId: string) => {
    if (!group) return;
    const current = allowedIds.length > 0 ? allowedIds : group.units.map((u) => u._id);
    const next = current.includes(unitId) ? current.filter((id) => id !== unitId) : [...current, unitId];
    if (next.length === 0) return; // keep at least one unit
    setAllowedIds(next.length === group.units.length ? [] : next);
    if (!next.includes(defaultUnitId ?? '')) setDefaultUnitId(group.units.find((u) => next.includes(u._id))?._id);
  };

  const submit = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await onSubmit({
        name: name.trim(),
        unitGroupId: group?._id,
        allowedUnitIds: group ? allowedIds : undefined,
        defaultUnitId: group ? (allowedUnits.find((u) => u._id === defaultUnitId) ?? allowedUnits[0])?._id : undefined,
        defaultQuantity: defaultQty,
        presetOverrides: group ? effectiveOverrides : undefined,
        countSuffix: offersSuffix && cleanSuffix ? cleanSuffix : null,
        recurring,
      });
      if (offersSuffix && cleanSuffix && group) rememberSuffix(group._id, cleanSuffix);
      setName(''); setDefaultQty(undefined); setRecurring(null); setSuffix('');
    } catch { /* toast shown by the store */ }
    setSaving(false);
  };

  const sectionLabel = 'block text-[10px] uppercase tracking-wider mb-1';
  const chip = (active: boolean) => ({
    background: active ? 'var(--c-accent)' : 'var(--c-surface2)',
    color: active ? 'var(--c-accent-fg)' : 'var(--c-text)',
  });
  const MEASURE_ICON: Record<string, string> = { weight: '⚖️', volume: '🥛', count: '🔢' };
  const measureChip = (active: boolean, label: string, onClick: () => void, key: string) => card ? (
    <button key={key} type="button" onClick={onClick} aria-pressed={active} className={`ie-chip ${active ? 'is-on' : ''}`}>
      {active ? '✓ ' : MEASURE_ICON[label.toLowerCase()] ? `${MEASURE_ICON[label.toLowerCase()]} ` : ''}{label}
    </button>
  ) : (
    <button key={key} type="button" onClick={onClick} className="text-xs rounded-full px-3 py-1" style={chip(active)}>{label}</button>
  );
  const savingLabel = card ? `Save ${name.trim() || 'item'}` : submitLabel;

  const kind = itemKind(name);
  return (
    <div className={card ? 'ie-card' : 'space-y-3'}>
      {card && <span className="ie-tag">✏️ EDITING</span>}
      <div className={card ? 'ie-head' : ''}>
        {card && (
          <span className="ie-avatar" aria-hidden>
            {kind ? <CartoonIcon kind={kind} size={34} /> : (name.trim().charAt(0).toUpperCase() || '?')}
          </span>
        )}
        <div className={card ? 'min-w-0 flex-1' : ''}>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }}
          placeholder="Item name, e.g. Tomato"
          className={card ? 'ie-title' : 't-input'}
          aria-label="Item name"
          autoFocus
        />
        {card && <p className="ie-meta">{[card.meta, 'tap the name to rename'].filter(Boolean).join(' · ')}</p>}
        </div>
        {card && onCancel && (
          <button type="button" className="ie-close" onClick={onCancel} aria-label="Close">✕</button>
        )}
      </div>
      <div>
        {duplicate && (
          <p className="text-xs mt-1" style={{ color: 'var(--c-expense)' }}>
            "{duplicate.name}" already exists.
            {onDuplicate && (
              <button type="button" onClick={() => onDuplicate(duplicate)} className="ml-1 font-semibold underline" style={{ color: 'var(--c-accent)' }}>
                Use it
              </button>
            )}
          </p>
        )}
      </div>

      <div>
        <span className={sectionLabel} style={{ color: 'var(--c-muted)' }}>Measured in</span>
        <div className={card ? 'flex flex-wrap gap-2' : 'flex flex-wrap gap-1.5'}>
          {measureChip(!group, 'None', () => pickGroup(''), 'none')}
          {groups.map((g) => measureChip(g._id === groupId, g.name, () => pickGroup(g._id), g._id))}
        </div>
        {card && !group && (
          <p className="ie-hint">No default quantity needed for “None”, so that field is hidden</p>
        )}
      </div>

      {group && (
        <div>
          <span className={sectionLabel} style={{ color: 'var(--c-muted)' }}>Units for this item</span>
          <div className="flex flex-wrap gap-1.5">
            {group.units.map((u) => {
              const on = allowedUnits.some((a) => a._id === u._id);
              return (
                <button key={u._id} type="button" onClick={() => toggleUnit(u._id)} className="text-xs rounded-full px-3 py-1" style={chip(on)}>
                  {on ? '✓ ' : ''}{u.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {group && offersSuffix && (() => {
        const base = rawGroup?.units.find((u) => u.factor === 1)?.name ?? 'pcs';
        const saved = (rawGroup?.suffixes ?? []).filter((s) => s !== cleanSuffix && s.startsWith(cleanSuffix));
        return (
          <div>
            <span className={sectionLabel} style={{ color: 'var(--c-muted)' }}>Call it</span>
            <input
              value={suffix}
              onChange={(e) => setSuffix(e.target.value.toLowerCase())}
              placeholder={`${base} (or pack, plate, cup…)`}
              className="t-input w-full text-sm"
              aria-label={`Name instead of ${base}`}
              maxLength={20}
            />
            {saved.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {saved.map((s) => (
                  <span key={s} className="text-xs rounded-full inline-flex items-center" style={chip(false)}>
                    <button type="button" className="pl-3 pr-1 py-1" onClick={() => setSuffix(s)}>{s}</button>
                    <button type="button" className="pr-2 py-1 opacity-60" onClick={() => forgetSuffix(rawGroup!._id, s)} aria-label={`Forget ${s}`}>✕</button>
                  </span>
                ))}
              </div>
            )}
            <p className="text-[10px] mt-1" style={{ color: 'var(--c-muted)' }}>
              {cleanSuffix ? `Shows as “2 ${cleanSuffix}” instead of “2 ${base}”.` : `Empty keeps “${base}”. New names are saved for next time.`}
            </p>
          </div>
        );
      })()}

      {(!card || group) && <div>
        <span className={sectionLabel} style={{ color: 'var(--c-muted)' }}>Default quantity</span>
        {group ? (
          <QuantityPicker
            units={allowedUnits}
            presetsOf={presetsOf}
            unitId={defaultUnitId}
            quantity={defaultQty}
            onChange={({ unitId, quantity }) => { setDefaultUnitId(unitId); setDefaultQty(quantity); }}
            label={name}
          />
        ) : (
          <input
            value={defaultQty ?? ''}
            onChange={(e) => setDefaultQty(parseFloat(e.target.value.replace(/[^0-9.]/g, '')) || undefined)}
            inputMode="decimal"
            placeholder="Optional"
            className="t-input w-28 text-sm"
          />
        )}
      </div>}

      {group && (
        <div>
          <span className={sectionLabel} style={{ color: 'var(--c-muted)' }}>Quick values</span>
          <div className="space-y-2">
            {allowedUnits.map((u) => (
              <div key={u._id} className="flex items-start gap-2">
                <span className="text-xs font-semibold w-10 pt-1" style={{ color: 'var(--c-text)' }}>{u.name}</span>
                <div className="flex-1 min-w-0">
                  <ValueChipsEditor values={presetsOf(u)} onChange={(v) => setQuickValues(u, v)} label={`${u.name} quick values`} />
                  {overrides[u._id] && (
                    <button type="button" onClick={() => setQuickValues(u, u.presets)} className="text-[10px] font-semibold mt-1" style={{ color: 'var(--c-accent)' }}>
                      Reset to {group.name} defaults ({u.presets.join(', ') || 'none'})
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <p className="text-[10px] mt-1" style={{ color: 'var(--c-muted)' }}>
            Tapped when adding a {name.trim() || 'transaction'}. Changes here apply to this item only.
          </p>
        </div>
      )}

      <RecurringFields value={recurring} onChange={setRecurring} nextDue={storedRecurring?.nextDue} name={name} />

      <div className={card ? 'ie-actions' : 'flex gap-2'}>
        {onCancel && <button type="button" onClick={onCancel} className={card ? 'ie-cancel' : 't-btn-ghost flex-1'}>Cancel</button>}
        <button type="button" onClick={submit} disabled={!canSave} className={card ? 'ie-save' : 't-btn-primary flex-1 disabled:opacity-40'}>
          {saving ? 'Saving...' : savingLabel}
        </button>
      </div>
    </div>
  );
}
