import { Crown, RefreshCw, X } from 'lucide-react';
import { useCordisStore } from '../store/useCordisStore';

export function MembersDrawer() {
  const {
    profile,
    servers,
    activeServerId,
    serverMembers,
    onlineUserIds,
    refreshServerMembers,
    setRightDrawer,
  } = useCordisStore();

  const activeServer = servers.find((s) => s.id === activeServerId);
  const onlineSet = new Set(onlineUserIds);
  if (profile) onlineSet.add(profile.id);

  const onlineMembers = serverMembers.filter((m) => onlineSet.has(m.userId));
  const offlineMembers = serverMembers.filter((m) => !onlineSet.has(m.userId));

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-l border-white/[0.06] bg-[#0f121a]">
      <div className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-4">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-white">Members</h3>
          <p className="truncate text-[11px] text-slate-400">
            {activeServer?.name ?? 'Server'} • {serverMembers.length} total
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title="Refresh members"
            onClick={() => void refreshServerMembers()}
            className="pressable rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setRightDrawer('none')}
            className="pressable rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="scroll-contain flex-1 space-y-5 overflow-y-auto p-3">
        <div>
          <div className="mb-2 px-1 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            Online — {onlineMembers.length}
          </div>
          <div className="space-y-1">
            {onlineMembers.map((m) => (
              <div
                key={m.userId}
                className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 hover:bg-white/[0.04]"
              >
                <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-semibold text-indigo-200">
                  {m.displayName[0]?.toUpperCase() ?? 'M'}
                  <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0f121a] bg-emerald-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span className="truncate text-xs font-semibold text-white">
                      {m.displayName}
                      {m.userId === profile?.id ? ' (You)' : ''}
                    </span>
                    {m.role === 'owner' && (
                      <Crown className="h-3 w-3 shrink-0 text-amber-400" />
                    )}
                  </div>
                  <div className="truncate text-[10px] text-slate-400">@{m.username}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {offlineMembers.length > 0 && (
          <div>
            <div className="mb-2 px-1 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              Offline — {offlineMembers.length}
            </div>
            <div className="space-y-1 opacity-60">
              {offlineMembers.map((m) => (
                <div
                  key={m.userId}
                  className="flex items-center gap-2.5 rounded-xl px-2 py-1.5"
                >
                  <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-700/60 text-xs font-semibold text-slate-300">
                    {m.displayName[0]?.toUpperCase() ?? 'M'}
                    <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0f121a] bg-slate-500" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-xs font-medium text-slate-300">
                        {m.displayName}
                      </span>
                      {m.role === 'owner' && (
                        <Crown className="h-3 w-3 shrink-0 text-amber-400" />
                      )}
                    </div>
                    <div className="truncate text-[10px] text-slate-500">@{m.username}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
