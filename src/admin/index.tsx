/**
 * The Appearance admin page. EmDash mounts it at `/_emdash/admin/plugins/appearance/appearance`.
 *
 * It uses plain HTML controls (`<input type="color">` for the pickers) and a scoped stylesheet, so it
 * needs only React, which the host provides, and no component library to keep in step with the admin's
 * own. It talks to the plugin's two routes with `apiFetch`, which sends the header EmDash requires. It is built
 * to `dist/admin` with the rest of the package; React and `emdash/plugin-utils` stay the host's.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { apiFetch } from 'emdash/plugin-utils';
import { ADMIN_PAGES, PLUGIN_ID } from '../constants';
import type { Appearance, AppearanceOptions, Overrides, TextStyle } from '../core/types';
import { errorsByField, formValues, readFailure, saveBody, toPickerHex, unavailableFontsNotice, type ApiFailure, type FormValues } from './form';

const BASE = `/_emdash/api/plugins/${PLUGIN_ID}`;

interface Limits {
  weights: number[];
  textCases: string[];
  letterSpacing: { min: number; max: number };
  lineHeight: { min: number; max: number };
  radius: { min: number; max: number };
  borderWidth: { min: number; max: number };
}

interface State {
  options: AppearanceOptions & { limits: Limits };
  defaults: Appearance;
  overrides: Overrides;
  appearance: Appearance;
  updatedAt: string | null;
}

interface SaveResult {
  saved: true;
  appearance: Appearance;
  updatedAt: string;
  purge: { ok: boolean; error?: string };
  unavailableFonts: Appearance['unavailableFonts'];
  unknownFamilies: Appearance['unknownFamilies'];
  fonts: 'checked' | 'skipped';
}

/** A failed route call: the message to show and, for a rejected save, which fields were wrong. */
class ApiError extends Error {
  constructor(readonly failure: ApiFailure) {
    super(failure.message);
  }
}

/** Calls a plugin route and unwraps EmDash's `{ success, data }` envelope. Throws {@link ApiError} for any non-2xx answer. */
async function post<T>(route: string, body: unknown, fallback: string): Promise<T> {
  const response = await apiFetch(`${BASE}/${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  if (!response.ok) throw new ApiError(readFailure(response.status, await response.json().catch(() => null), fallback));
  return ((await response.json()) as { data: T }).data;
}

const css = `
.appearance-page { max-width: 56rem; display: grid; gap: 2rem; font: inherit; }
.appearance-page fieldset { border: 1px solid color-mix(in srgb, currentColor 20%, transparent); border-radius: 0.5rem; padding: 1rem 1.25rem; display: grid; gap: 1rem; }
.appearance-page legend { font-weight: 600; padding: 0 0.5rem; }
.appearance-page .row { display: grid; gap: 0.75rem 1rem; grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); align-items: end; }
.appearance-page label { display: grid; gap: 0.25rem; font-size: 0.875rem; }
.appearance-page .check { display: flex; align-items: center; gap: 0.5rem; }
.appearance-page input[type="text"], .appearance-page input[type="number"], .appearance-page select { font: inherit; padding: 0.4rem 0.5rem; border: 1px solid color-mix(in srgb, currentColor 30%, transparent); border-radius: 0.375rem; background: transparent; color: inherit; min-width: 0; }
.appearance-page input[type="color"] { width: 2.5rem; height: 2.25rem; padding: 0; border: 1px solid color-mix(in srgb, currentColor 30%, transparent); border-radius: 0.375rem; background: transparent; }
.appearance-page .colour { display: flex; gap: 0.5rem; align-items: center; }
.appearance-page .colour input[type="text"] { flex: 1; }
.appearance-page .error { color: #b42318; font-size: 0.8125rem; }
.appearance-page .notice { padding: 0.75rem 1rem; border-radius: 0.5rem; border: 1px solid color-mix(in srgb, currentColor 25%, transparent); }
.appearance-page .notice.bad { border-color: #b42318; }
.appearance-page .notice.warn { border-color: #b54708; }
.appearance-page .actions { display: flex; gap: 0.75rem; align-items: center; }
.appearance-page button { font: inherit; padding: 0.5rem 1rem; border-radius: 0.375rem; border: 1px solid color-mix(in srgb, currentColor 30%, transparent); background: transparent; color: inherit; cursor: pointer; }
.appearance-page button.primary { background: #1d4ed8; border-color: #1d4ed8; color: #fff; }
.appearance-page button:disabled { opacity: 0.6; cursor: default; }
.appearance-page .hint { font-size: 0.8125rem; opacity: 0.75; }
`;

function ColourField(props: { label: string; value: string; path: string; errors: Record<string, string>; onChange(value: string): void }) {
  const error = props.errors[props.path];
  return (
    <label>
      {props.label}
      <span className="colour">
        <input type="color" value={toPickerHex(props.value)} aria-label={`${props.label}, colour picker`} onChange={(event) => props.onChange(event.target.value)} />
        <input type="text" value={props.value} aria-label={`${props.label}, colour value`} spellCheck={false} onChange={(event) => props.onChange(event.target.value)} />
      </span>
      {error ? <span className="error">{error}</span> : null}
    </label>
  );
}

function NumberField(props: { label: string; value: number; min: number; max: number; step: number; path: string; errors: Record<string, string>; onChange(value: number): void }) {
  const error = props.errors[props.path];
  return (
    <label>
      {props.label}
      <input
        type="number"
        value={Number.isFinite(props.value) ? props.value : ''}
        min={props.min}
        max={props.max}
        step={props.step}
        onChange={(event) => props.onChange(event.target.value === '' ? Number.NaN : Number(event.target.value))}
      />
      {error ? <span className="error">{error}</span> : null}
    </label>
  );
}

function Field(props: { label: string; path: string; errors: Record<string, string>; children: ReactNode }) {
  const error = props.errors[props.path];
  return (
    <label>
      {props.label}
      {props.children}
      {error ? <span className="error">{error}</span> : null}
    </label>
  );
}

function TextRole(props: {
  role: string;
  label: string;
  style: TextStyle;
  options: State['options'];
  errors: Record<string, string>;
  onChange(patch: Partial<TextStyle>): void;
}) {
  const { role, style, options, errors, onChange } = props;
  const path = (field: string) => `text.${role}.${field}`;
  const { limits } = options;
  return (
    <fieldset>
      <legend>{props.label}</legend>
      <div className="row">
        <Field label="Font family (Google Fonts)" path={path('family')} errors={errors}>
          <input type="text" value={style.family} spellCheck={false} onChange={(event) => onChange({ family: event.target.value })} />
        </Field>
        <Field label="Weight" path={path('weight')} errors={errors}>
          <select value={style.weight} onChange={(event) => onChange({ weight: Number(event.target.value) })}>
            {limits.weights.map((weight) => (
              <option key={weight} value={weight}>
                {weight}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Size (step on the type scale)" path={path('size')} errors={errors}>
          <select value={style.size} onChange={(event) => onChange({ size: event.target.value })}>
            {options.steps.map((step) => (
              <option key={step.name} value={step.name}>
                {step.label ?? step.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Case" path={path('textCase')} errors={errors}>
          <select value={style.textCase} onChange={(event) => onChange({ textCase: event.target.value as TextStyle['textCase'] })}>
            {limits.textCases.map((textCase) => (
              <option key={textCase} value={textCase}>
                {textCase}
              </option>
            ))}
          </select>
        </Field>
        <NumberField label="Letter spacing (em)" value={style.letterSpacing} min={limits.letterSpacing.min} max={limits.letterSpacing.max} step={0.005} path={path('letterSpacing')} errors={errors} onChange={(letterSpacing) => onChange({ letterSpacing })} />
        <NumberField label="Line height" value={style.lineHeight} min={limits.lineHeight.min} max={limits.lineHeight.max} step={0.05} path={path('lineHeight')} errors={errors} onChange={(lineHeight) => onChange({ lineHeight })} />
        <ColourField label="Colour" value={style.color} path={path('color')} errors={errors} onChange={(color) => onChange({ color })} />
        <label className="check">
          <input type="checkbox" checked={style.italic} onChange={(event) => onChange({ italic: event.target.checked })} />
          Italic
        </label>
      </div>
    </fieldset>
  );
}

export function AppearancePage() {
  const [state, setState] = useState<State | null>(null);
  const [values, setValues] = useState<FormValues | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'warn' | 'bad'; messages: string[] } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    post<State>('state', {}, 'Could not load the appearance settings')
      .then((loaded) => {
        if (cancelled) return;
        setState(loaded);
        setValues(formValues(loaded.appearance));
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : 'Could not load the appearance settings');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loadError) return <p role="alert">{loadError}</p>;
  if (!state || !values) return <p>Loading appearance...</p>;
  const { options } = state;
  const fontNotices = unavailableFontsNotice(state.appearance.unavailableFonts, state.appearance.unknownFamilies);

  const update = (change: (draft: FormValues) => void) => {
    setValues((current) => {
      if (!current) return current;
      const draft = structuredClone(current);
      change(draft);
      return draft;
    });
  };

  const reset = () => {
    // Back to the site's defaults: the form only; nothing changes until Save.
    setValues(formValues(state.defaults));
    setFieldErrors({});
    setNotice(null);
  };

  const save = async () => {
    setBusy(true);
    setNotice(null);
    setFieldErrors({});
    try {
      const result = await post<SaveResult>('save', saveBody(values), 'Could not save');
      setState({ ...state, appearance: result.appearance, updatedAt: result.updatedAt });
      setValues(formValues(result.appearance));
      const messages = ['Saved.'];
      let kind: 'ok' | 'warn' = 'ok';
      if (!result.purge.ok) {
        kind = 'warn';
        messages.push(`The site's cached pages could not be cleared (${result.purge.error ?? 'unknown reason'}). They will show the old look until the cache expires. Saving again tries once more.`);
      }
      if (result.fonts === 'skipped') messages.push('Google Fonts could not be asked whether it has these fonts. If a font is wrong the page falls back to the site font.');
      setNotice({ kind, messages });
    } catch (error) {
      if (error instanceof ApiError && error.failure.errors.length > 0) {
        // A rejected save lists each problem with the field it is about.
        const { fields, general } = errorsByField(error.failure.errors);
        setFieldErrors(fields);
        setNotice({ kind: 'bad', messages: [Object.keys(fields).length > 0 ? 'Not saved. Fix the marked fields.' : 'Not saved.', ...general] });
      } else {
        setNotice({ kind: 'bad', messages: [error instanceof Error ? error.message : 'Could not save'] });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="appearance-page">
      <style>{css}</style>
      <header>
        <h1>Appearance</h1>
        <p className="hint">
          Changes apply to the whole site once saved. {state.updatedAt ? `Last saved ${new Date(state.updatedAt).toLocaleString()}.` : 'Nothing saved yet: the site shows its own design.'}
        </p>
      </header>

      {fontNotices.length > 0 ? (
        <div className="notice warn" role="status">
          {fontNotices.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      ) : null}

      {notice ? (
        <div className={`notice ${notice.kind === 'ok' ? '' : notice.kind}`} role={notice.kind === 'bad' ? 'alert' : 'status'}>
          {notice.messages.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      ) : null}

      <fieldset>
        <legend>Colours</legend>
        <div className="row">
          {options.colors.map((colour) => (
            <ColourField
              key={colour.role}
              label={colour.label}
              value={values.colors[colour.role] ?? colour.default}
              path={`colors.${colour.role}`}
              errors={fieldErrors}
              onChange={(value) => update((draft) => void (draft.colors[colour.role] = value))}
            />
          ))}
        </div>
      </fieldset>

      {options.textRoles.map((role) => (
        <TextRole
          key={role.role}
          role={role.role}
          label={role.label}
          style={values.text[role.role] ?? role.defaults}
          options={options}
          errors={fieldErrors}
          onChange={(patch) => update((draft) => void (draft.text[role.role] = { ...(draft.text[role.role] ?? role.defaults), ...patch }))}
        />
      ))}

      <fieldset>
        <legend>Shapes, links and buttons</legend>
        <div className="row">
          <NumberField label="Corner radius (px)" value={values.shape.radius} min={options.limits.radius.min} max={options.limits.radius.max} step={1} path="shape.radius" errors={fieldErrors} onChange={(radius) => update((draft) => void (draft.shape.radius = radius))} />
          <NumberField label="Border width (px)" value={values.shape.borderWidth} min={options.limits.borderWidth.min} max={options.limits.borderWidth.max} step={0.5} path="shape.borderWidth" errors={fieldErrors} onChange={(borderWidth) => update((draft) => void (draft.shape.borderWidth = borderWidth))} />
          <label className="check">
            <input type="checkbox" checked={values.links.underline} onChange={(event) => update((draft) => void (draft.links.underline = event.target.checked))} />
            Underline links
          </label>
          <ColourField label="Link hover colour" value={values.links.hoverColor} path="links.hoverColor" errors={fieldErrors} onChange={(value) => update((draft) => void (draft.links.hoverColor = value))} />
          <NumberField label="Button corner radius (px)" value={values.buttons.radius} min={options.limits.radius.min} max={options.limits.radius.max} step={1} path="buttons.radius" errors={fieldErrors} onChange={(radius) => update((draft) => void (draft.buttons.radius = radius))} />
          <ColourField label="Button hover colour" value={values.buttons.hoverColor} path="buttons.hoverColor" errors={fieldErrors} onChange={(value) => update((draft) => void (draft.buttons.hoverColor = value))} />
        </div>
      </fieldset>

      <div className="actions">
        <button type="button" className="primary" disabled={busy} onClick={save}>
          {busy ? 'Saving...' : 'Save'}
        </button>
        <button type="button" disabled={busy} onClick={reset}>
          Reset form to the site's design
        </button>
        <span className="hint">Reset only fills the form; it takes effect when you save.</span>
      </div>
    </div>
  );
}

/** Keyed by the page paths the plugin declares. */
export const pages = { [ADMIN_PAGES[0].path]: AppearancePage };
