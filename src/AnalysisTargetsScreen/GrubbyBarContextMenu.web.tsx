import React, { useEffect, useRef } from "react";

const { createPortal }: {
  createPortal: (children: React.ReactNode, container: Element) => React.ReactPortal;
} = require("react-dom");

type Props = {
  x: number;
  y: number;
  label: string;
  hasSelection?: boolean;
  colours: { panelBackground: string; border: string; text: string };
  onSave: () => void;
  onClose: () => void;
};

const GrubbyBarContextMenu: React.FC<Props> = ({
  x,
  y,
  label,
  hasSelection = false,
  colours,
  onSave,
  onClose,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement;
    buttonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (previousFocus instanceof HTMLElement) previousFocus.focus();
        onClose();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("scroll", onClose, true);
    window.addEventListener("resize", onClose);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("scroll", onClose, true);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={hasSelection ? "Actions for selected bars" : `Actions for ${label}`}
      style={{
        position: "fixed",
        left: Math.max(0, Math.min(x, window.innerWidth - 220)),
        top: Math.max(0, Math.min(y, window.innerHeight - 48)),
        zIndex: 10000,
        width: 220,
        padding: 4,
        backgroundColor: colours.panelBackground,
        border: `1px solid ${colours.border}`,
        borderRadius: 6,
        boxShadow: "0 4px 12px rgba(0, 0, 0, 0.2)",
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        role="menuitem"
        onClick={onSave}
        style={{
          width: "100%",
          minHeight: 38,
          padding: "8px 10px",
          textAlign: "left",
          background: "transparent",
          border: 0,
          borderRadius: 4,
          color: colours.text,
          cursor: "pointer",
          fontSize: 14,
        }}
      >
        {hasSelection ? "Save selected bars as Crop" : "Save as Crop"}
      </button>
    </div>,
    document.body,
  );
};

export default GrubbyBarContextMenu;
