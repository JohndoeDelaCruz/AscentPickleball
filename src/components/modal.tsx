"use client";
import { useEffect, useId, useRef } from "react";
import { X, type LucideIcon } from "lucide-react";
export function Modal({
  title,
  onClose,
  children,
  closing = false,
  className,
  placement,
  headerDetails,
  customBody = false,
  icon: Icon,
  danger = false,
  closeDisabled = false,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  closing?: boolean;
  className?: string;
  placement?: "right";
  headerDetails?: React.ReactNode;
  customBody?: boolean;
  icon?: LucideIcon;
  danger?: boolean;
  closeDisabled?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current!;
    const previous = document.activeElement as HTMLElement | null;
    element.showModal();
    const bodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = bodyOverflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  // Changing views can remove the focused button while the dialog stays open.
  useEffect(() => {
    if (dialog.current?.open && document.activeElement === document.body) {
      dialog.current.focus({ preventScroll: true });
    }
  }, [title]);
  return (
    <dialog
      ref={dialog}
      className={className ? `modal ${className}` : "modal"}
      data-placement={placement}
      data-danger={danger || undefined}
      data-closing={closing || undefined}
      inert={closing}
      onCancel={(e) => {
        e.preventDefault();
        if (!closing && !closeDisabled) onClose();
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget || closing || closeDisabled) return;
        const { left, right, top, bottom } = e.currentTarget.getBoundingClientRect();
        if (e.clientX < left || e.clientX >= right || e.clientY < top || e.clientY >= bottom) {
          onClose();
        }
      }}
      aria-labelledby={titleId}
    >
      <div className="modal-header">
        {Icon && <span className="modal-symbol" aria-hidden="true"><Icon size={23} strokeWidth={1.9} /></span>}
        <div className="modal-heading">
          <h2 id={titleId}>{title}</h2>
          {headerDetails}
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label="Close dialog"
          disabled={closeDisabled}
          onClick={onClose}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      {customBody || placement === "right" ? children : <div className="modal-body">{children}</div>}
    </dialog>
  );
}
