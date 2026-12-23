import { useState } from 'react';
import { Check, X } from 'lucide-react';

// 그 자리에서 글 한 줄 고치기: 입력칸 + 저장·취소. Enter 저장, Esc 취소
export default function InlineEdit({ value, placeholder, onSave, onCancel }) {
  const [text, setText] = useState(value ?? '');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    await onSave(text.trim());
    setBusy(false);
  };

  return (
    <div className="inline-edit">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        autoFocus
        onKeyDown={(e) => {
          if (e.key === 'Enter') save();
          if (e.key === 'Escape') onCancel();
        }}
      />
      <button className="icon-btn save" aria-label="저장" onClick={save} disabled={busy}>
        <Check size={16} strokeWidth={3} />
      </button>
      <button className="icon-btn" aria-label="취소" onClick={onCancel}>
        <X size={16} />
      </button>
    </div>
  );
}
