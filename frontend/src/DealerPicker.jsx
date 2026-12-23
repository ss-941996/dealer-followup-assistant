import React, { useEffect, useRef, useState } from "react";

const dealerLabel = (dealer) => `${dealer.Dealer} (${dealer.DealerID})`;
const optionID = (dealer) => `dealer-option-${dealer.DealerID}`;

export default function DealerPicker({ dealers, dealerID, onSelectDealer }) {
  const [query, setQuery] = useState(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const input = useRef(null);
  const activeOption = useRef(null);
  const open = query !== null;
  const selected = dealers.find((dealer) => dealer.DealerID === dealerID);
  const keywords = open ? query.trim().toLowerCase().split(/\s+/).filter(Boolean) : [];
  const matches = dealers.filter((dealer) => {
    const text = `${dealer.Dealer.toLowerCase()} ${dealer.DealerID}`;
    return keywords.every((keyword) => text.includes(keyword));
  });
  const active = matches[activeIndex];

  useEffect(() => {
    if (open && active) activeOption.current?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  useEffect(() => {
    if (!open && document.activeElement === input.current) input.current.select();
  }, [open]);

  function close() {
    setQuery(null);
    setActiveIndex(-1);
  }

  function choose(dealer) {
    onSelectDealer(dealer.DealerID);
    close();
  }

  function handleKey(event) {
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        event.preventDefault();
        if (!open) setQuery("");
        const direction = event.key === "ArrowDown" ? 1 : -1;
        const next = activeIndex < 0 && direction < 0 ? matches.length - 1 : activeIndex + direction;
        setActiveIndex(matches.length ? Math.max(0, Math.min(next, matches.length - 1)) : -1);
        break;
      }
      case "Enter":
        if (open && active) {
          event.preventDefault();
          choose(active);
        }
        break;
      case "Escape":
        if (open) {
          event.preventDefault();
          close();
        }
        break;
    }
  }

  return (
    <div className="dealer-picker" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) close();
    }}>
      <label htmlFor="dealer-to-inspect">Dealer to inspect</label>
      <input
        ref={input}
        id="dealer-to-inspect"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls="dealer-options"
        aria-activedescendant={open && active ? optionID(active) : undefined}
        placeholder="Search by dealer name or ID"
        value={open ? query : selected ? dealerLabel(selected) : ""}
        onFocus={() => setQuery("")}
        onClick={() => { if (!open) setQuery(""); }}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(0);
        }}
        onKeyDown={handleKey}
      />
      <button
        type="button"
        className="dealer-picker-toggle"
        tabIndex={-1}
        aria-label={open ? "Hide dealers" : "Show all dealers"}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          input.current.focus();
          if (open) close();
          else setQuery("");
        }}
      />
      <div className="dealer-picker-popup" hidden={!open}>
        <ul id="dealer-options" role="listbox" aria-label="Dealers">
          {open && matches.map((dealer) => (
            <li
              id={optionID(dealer)}
              key={dealer.DealerID}
              ref={dealer === active ? activeOption : null}
              role="option"
              aria-selected={dealer.DealerID === dealerID}
              data-active={dealer === active}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(dealer)}
            >
              {dealerLabel(dealer)}
            </li>
          ))}
        </ul>
        {open && matches.length === 0 && <p role="status">No dealers match your search.</p>}
      </div>
    </div>
  );
}
