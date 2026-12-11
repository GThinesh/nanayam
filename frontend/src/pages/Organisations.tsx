import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { PageHeader } from "../components/PageHeader";
import { messageFor } from "../lib/errors";
import { useResource } from "../lib/useResource";
import { useUi } from "../state/UiProvider";
import type { Organisation } from "../types";

function OrganisationRow({
  organisation,
  archived = false,
  busy,
  onEdit,
  onArchive,
  onRestore,
}: {
  organisation: Organisation;
  archived?: boolean;
  busy: boolean;
  onEdit: (organisation: Organisation) => void;
  onArchive: (organisation: Organisation) => void;
  onRestore: (organisation: Organisation) => void;
}) {
  return (
    <div className="org-row" data-archived={archived || undefined}>
      <div>
        <div className="cat-name">{organisation.name}</div>
        <div className="cat-sub">{archived ? "Archived" : "Active"}</div>
      </div>
      <div className="cat-amount">{organisation.country ?? "—"}</div>
      <div className="cat-actions">
        {archived ? (
          <button type="button" disabled={busy} onClick={() => onRestore(organisation)}>
            {busy ? "Restoring…" : "Restore"}
          </button>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => onEdit(organisation)}>
              Edit
            </button>
            <button type="button" disabled={busy} onClick={() => onArchive(organisation)}>
              {busy ? "Archiving…" : "Archive"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function Organisations() {
  const { showToast } = useUi();
  const organisations = useResource<Organisation[]>(
    (signal) => api.organisations.list(true, signal),
    [],
  );
  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const data = organisations.data ?? [];
  const active = data.filter((organisation) => !organisation.archived);
  const archived = data.filter((organisation) => organisation.archived);

  function resetForm() {
    setName("");
    setCountry("");
    setEditingId(null);
    setFormError(null);
  }

  function startEdit(organisation: Organisation) {
    setEditingId(organisation.id);
    setName(organisation.name);
    setCountry(organisation.country ?? "");
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    if (name.trim() === "") {
      setFormError("Organisation name is required.");
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await api.organisations.update(editingId, {
          name: name.trim(),
          country: country.trim() || undefined,
        });
        showToast("Organisation updated");
      } else {
        await api.organisations.create({
          name: name.trim(),
          country: country.trim() || undefined,
        });
        showToast("Organisation added");
      }
      resetForm();
      organisations.reload();
    } catch (caught) {
      setFormError(messageFor(caught));
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive(organisation: Organisation) {
    setActionError(null);
    setBusyId(organisation.id);
    try {
      await api.organisations.remove(organisation.id);
      showToast("Organisation archived");
      organisations.reload();
    } catch (caught) {
      setActionError(messageFor(caught));
    } finally {
      setBusyId(null);
    }
  }

  async function handleRestore(organisation: Organisation) {
    setActionError(null);
    setBusyId(organisation.id);
    try {
      await api.organisations.update(organisation.id, {
        name: organisation.name,
        country: organisation.country,
        archived: false,
      });
      showToast("Organisation restored");
      organisations.reload();
    } catch (caught) {
      setActionError(messageFor(caught));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeader kicker="Setup" title="Organisations">
        <Link className="btn small ghost" to="/settings">
          Back to settings
        </Link>
      </PageHeader>

      <div className="content">
        <p className="note" style={{ maxWidth: 780, margin: "0 0 8px" }}>
          Banks and institutions that accounts can reference. Case and spacing variants were merged
          once; use rename to fix a typo and archive to hide an organisation from the account form.
        </p>

        <div className="cols">
          <div>
            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">All organisations</h2>
                <span className="panel-sub">{active.length} active</span>
              </div>

              {organisations.error ? (
                <p className="form-error" role="alert">
                  {messageFor(organisations.error)}
                </p>
              ) : null}
              {organisations.loading && data.length === 0 ? (
                <p className="panel-sub" role="status">
                  Loading organisations…
                </p>
              ) : null}
              {!organisations.loading && !organisations.error && data.length === 0 ? (
                <p className="panel-sub">No organisations yet. Add the first one beside this list.</p>
              ) : null}
              {actionError ? (
                <p className="form-error" role="alert">
                  {actionError}
                </p>
              ) : null}

              <div className="org-list">
                {active.map((organisation) => (
                  <OrganisationRow
                    key={organisation.id}
                    organisation={organisation}
                    busy={busyId === organisation.id}
                    onEdit={startEdit}
                    onArchive={handleArchive}
                    onRestore={handleRestore}
                  />
                ))}
              </div>

              {archived.length > 0 ? (
                <details className="archived">
                  <summary>Archived · {archived.length}</summary>
                  <div className="org-list">
                    {archived.map((organisation) => (
                      <OrganisationRow
                        key={organisation.id}
                        organisation={organisation}
                        archived
                        busy={busyId === organisation.id}
                        onEdit={startEdit}
                        onArchive={handleArchive}
                        onRestore={handleRestore}
                      />
                    ))}
                  </div>
                </details>
              ) : null}
            </section>
          </div>

          <div>
            <section className="panel">
              <div className="panel-head">
                <h2 className="panel-title">
                  {editingId ? "Edit organisation" : "New organisation"}
                </h2>
                <span className="panel-sub">Country is optional</span>
              </div>
              <form className="slip-body" style={{ padding: 0 }} onSubmit={handleSubmit}>
                <div className="field">
                  <label htmlFor="org-name">Name</label>
                  <input
                    id="org-name"
                    placeholder="e.g. Swedbank"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="org-country">Country</label>
                  <input
                    id="org-country"
                    placeholder="SE"
                    maxLength={2}
                    pattern="[A-Za-z]{2}"
                    value={country}
                    onChange={(event) => setCountry(event.target.value.toUpperCase())}
                  />
                  <span className="field-hint">Two-letter ISO code, for example SE or LK.</span>
                </div>

                {formError ? (
                  <p className="form-error" role="alert">
                    {formError}
                  </p>
                ) : null}

                <div className="form-actions">
                  <button className="btn primary" type="submit" disabled={saving}>
                    {saving ? "Saving…" : editingId ? "Save changes" : "Add organisation"}
                  </button>
                  {editingId ? (
                    <button className="btn small ghost" type="button" onClick={resetForm}>
                      Cancel
                    </button>
                  ) : null}
                </div>
              </form>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
