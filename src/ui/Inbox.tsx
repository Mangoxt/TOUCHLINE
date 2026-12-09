import { useState } from "react";
import { useGame } from "../game/store";
import { Panel, Pill } from "./components";
import { fmtDate } from "../game/core";

export default function Inbox() {
  const career = useGame((s) => s.career)!;
  const markRead = useGame((s) => s.markRead);
  const [selected, setSelected] = useState<string | null>(career.inbox[0]?.id ?? null);
  const msg = career.inbox.find((m) => m.id === selected) ?? career.inbox[0];

  const tone = { info: "neutral", good: "good", bad: "bad", board: "mint" } as const;

  return (
    <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
      <Panel title={`Gelen Kutusu · ${career.inbox.filter((m) => !m.read).length} okunmamış`}>
        <div className="max-h-[calc(100vh-190px)] overflow-y-auto">
          {career.inbox.map((m) => (
            <button
              key={m.id}
              onClick={() => {
                setSelected(m.id);
                markRead(m.id);
              }}
              className={`block w-full border-b border-[#16201e] px-4 py-3 text-left transition ${
                msg?.id === m.id ? "bg-[#13211e]" : "row-hover"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`truncate text-[12px] ${m.read ? "text-[#9fb0ac]" : "font-semibold text-white"}`}>
                  {m.from}
                </span>
                <span className="num shrink-0 text-[10px] text-[#6b7c78]">{fmtDate(m.date).slice(0, 6)}</span>
              </div>
              <div className={`truncate text-[12px] ${m.read ? "text-[#7f918d]" : "text-[#d7e2df]"}`}>{m.subject}</div>
            </button>
          ))}
          {career.inbox.length === 0 && <div className="p-4 text-[12px] text-[#7f918d]">Mesaj yok.</div>}
        </div>
      </Panel>

      {msg && (
        <Panel
          title={msg.subject}
          action={<Pill tone={tone[msg.tone]}>{msg.from}</Pill>}
        >
          <div className="p-5">
            <div className="num mb-3 text-[11px] text-[#7f918d]">{fmtDate(msg.date)}</div>
            <div className="whitespace-pre-line text-[13px] leading-6 text-[#dbe6e3]">{msg.body}</div>
          </div>
        </Panel>
      )}
    </div>
  );
}
