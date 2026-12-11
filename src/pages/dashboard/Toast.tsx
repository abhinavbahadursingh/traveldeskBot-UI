import { Icon } from '../../components/ui/Icon';

/** Bottom toast. `onUndo`: a short confirmation with Undo. `onClose`: a warning the
 *  reader dismisses (may wrap to several lines). */
export function Toast({ text, onUndo, onClose }: { text: string; onUndo?: () => void; onClose?: () => void }) {
  return (
    <div className="toastwrap">
      <div className={'toast pop' + (onClose ? ' toast-note' : '')} role={onClose ? 'alert' : 'status'}>
        <Icon name={onUndo ? 'check' : 'warn'} size={18} aria-hidden="true" />
        <span>{text}</span>
        {onUndo && <button className="undo" onClick={onUndo}>Undo</button>}
        {onClose && <button className="undo" onClick={onClose}>Got it</button>}
      </div>
    </div>
  );
}
