import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { api } from "../api/client";
import { messageFor } from "../lib/errors";
import { useResource } from "../lib/useResource";
import type { Organisation } from "../types";

interface OrganisationPickerProps {
  id?: string;
  value: string;
  valueName: string;
  onChange: (id: string, name: string) => void;
  disabled?: boolean;
}

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Searchable organisation field. Selects an existing record or creates one inline. */
export function OrganisationPicker({
  id,
  value,
  valueName,
  onChange,
  disabled = false,
}: OrganisationPickerProps) {
  const listId = useId();
  const organisations = useResource<Organisation[]>(
    (signal) => api.organisations.list(false, signal),
    [],
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const data = useMemo(() => organisations.data ?? [], [organisations.data]);
  const needle = normalizeName(query);
  const filtered = useMemo(
    () =>
      needle === ""
        ? data
        : data.filter((organisation) => normalizeName(organisation.name).includes(needle)),
    [data, needle],
  );
  const exact = data.some((organisation) => normalizeName(organisation.name) === needle);
  const canCreate = needle !== "" && !exact;
  const rows = canCreate ? [...filtered, null] : filtered;

  function openList() {
    if (disabled) return;
    setQuery(valueName);
    setOpen(true);
    setActiveIndex(-1);
    setError(null);
  }

  function closeList() {
    setOpen(false);
    setQuery("");
    setActiveIndex(-1);
  }

  function choose(organisation: Organisation) {
    onChange(organisation.id, organisation.name);
    closeList();
  }

  async function createOrganisation() {
    const name = query.trim();
    if (name === "" || creating) return;
    setCreating(true);
    setError(null);
    try {
      const created = await api.organisations.create({ name });
      onChange(created.id, created.name);
      closeList();
      organisations.reload();
    } catch (caught) {
      setError(messageFor(caught));
      organisations.reload();
    } finally {
      setCreating(false);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => Math.min(index + 1, rows.length - 1));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
      return;
    }
    if (event.key === "Enter" && open) {
      const organisation =
        activeIndex >= 0 ? rows[activeIndex] : needle === "" ? undefined : filtered[0];
      if (organisation) {
        event.preventDefault();
        choose(organisation);
      } else if (canCreate) {
        event.preventDefault();
        void createOrganisation();
      } else {
        closeList();
      }
      return;
    }
    if (event.key === "Escape") {
      closeList();
      inputRef.current?.blur();
    }
  }

  return (
    <div className="combo">
      <input
        id={id}
        ref={inputRef}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        disabled={disabled || creating}
        placeholder="e.g. Swedbank"
        value={open ? query : valueName}
        onFocus={openList}
        onClick={() => {
          if (!open) openList();
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          setActiveIndex(-1);
          if (value) onChange("", "");
        }}
        onBlur={closeList}
        onKeyDown={handleKeyDown}
      />

      {value !== "" ? (
        <button
          type="button"
          className="combo-clear"
          aria-label="Clear organisation"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            onChange("", "");
            setQuery("");
            setOpen(false);
          }}
        >
          ×
        </button>
      ) : null}

      {open ? (
        <ul id={listId} className="combo-list" role="listbox">
          {filtered.map((organisation, index) => (
            <li
              key={organisation.id}
              role="option"
              aria-selected={index === activeIndex}
              className={index === activeIndex ? "combo-option active" : "combo-option"}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(organisation)}
            >
              <span>{organisation.name}</span>
              {organisation.country ? (
                <span className="combo-country">{organisation.country}</span>
              ) : null}
            </li>
          ))}

          {canCreate ? (
            <li
              role="option"
              aria-selected={activeIndex === filtered.length}
              className={
                activeIndex === filtered.length ? "combo-option active" : "combo-option"
              }
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => void createOrganisation()}
            >
              {creating ? "Creating…" : `Create “${query.trim()}”`}
            </li>
          ) : null}

          {filtered.length === 0 && !canCreate ? (
            <li className="combo-empty">No organisations yet. Type a name to create one.</li>
          ) : null}
        </ul>
      ) : null}

      {error ? <span className="field-hint combo-error">{error}</span> : null}
    </div>
  );
}
