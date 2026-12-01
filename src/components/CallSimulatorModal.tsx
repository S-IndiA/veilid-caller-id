import { Phone, PhoneOff, ShieldAlert, ShieldCheck, Ban } from 'lucide-react';
import type { CallerVerdict } from '../types/caller';

interface CallSimulatorModalProps {
  verdict: CallerVerdict;
  onAccept: () => void;
  onDecline: () => void;
  onBlock: () => void;
}

export function CallSimulatorModal({
  verdict,
  onAccept,
  onDecline,
  onBlock,
}: CallSimulatorModalProps) {
  const isDanger =
    verdict.status === 'blocked' ||
    verdict.status === 'spam' ||
    verdict.status === 'suspicious';

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className={`call-screen ${isDanger ? 'call-danger' : 'call-safe'}`}>
        <div className="call-ring-badge">
          {verdict.status === 'blocked'
            ? 'AUTO-BLOCKED CALL'
            : 'SIMULATED INCOMING CALL'}
        </div>

        <div className="call-avatar">
          {isDanger ? <ShieldAlert size={36} /> : <ShieldCheck size={36} />}
        </div>

        <h2 className="call-caller-name">{verdict.label}</h2>
        <p className="call-number">{verdict.normalizedNumber || verdict.number}</p>

        <div className="call-verdict-pill">
          <span>Status: {verdict.status.toUpperCase()}</span>
          <span>•</span>
          <span>Risk Score: {verdict.riskScore}/100</span>
        </div>

        <ul className="call-reasons">
          {verdict.reasons.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>

        <div className="call-actions">
          <button className="btn-call btn-decline" onClick={onDecline}>
            <PhoneOff size={18} />
            Decline
          </button>
          <button className="btn-call btn-block" onClick={onBlock}>
            <Ban size={18} />
            Block Locally
          </button>
          <button className="btn-call btn-accept" onClick={onAccept}>
            <Phone size={18} />
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
