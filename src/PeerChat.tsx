import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createChatChannel,
  deleteChatChannel,
  deleteChatMessage,
  fetchChatChannels,
  fetchChatMessages,
  joinChatByCode,
  leaveChatChannel,
  pinChatMessage,
  postChatMessage,
  regenerateChatInviteCode,
  toggleChatReaction,
  type ChatChannel,
  type ChatMessage
} from './backend';
import { Badge, Heading, Panel, Select } from './ui';
import {
  Check,
  Copy,
  Hash,
  KeyRound,
  Lock,
  LogOut,
  MessageSquare,
  Pin,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Send,
  Trash2,
  Users,
  X
} from 'lucide-react';

const SCOPE_LABELS: Record<ChatChannel['scope'], string> = {
  common: 'CAMPUS COMMON ROOM',
  class: 'MY CLASS SECTIONS',
  group: 'STUDY GROUPS',
  project: 'PROJECT ROOMS',
  year: 'BY ACADEMIC YEAR',
  stream: 'BY STREAM / BRANCH'
};

const QUICK_EMOJIS = ['👍', '❤️', '🔥', '🎉', '💡'];

export function PeerChat({
  currentUserId,
  notify
}: {
  currentUserId: string;
  notify: (msg: string) => void;
}) {
  const [channels, setChannels] = useState<ChatChannel[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [channelQuery, setChannelQuery] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [seenCounts, setSeenCounts] = useState<Record<string, number>>({});

  // Create channel modal
  const [creatingChannel, setCreatingChannel] = useState(false);
  const [newScope, setNewScope] = useState<'group' | 'project' | 'class' | 'year' | 'stream'>('group');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPrivate, setNewPrivate] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  async function loadChannels() {
    try {
      const list = await fetchChatChannels();
      setChannels(list);
      setActiveId(prev => (prev && list.some(c => c.id === prev) ? prev : (list[0]?.id ?? '')));
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load chat channels.');
    } finally {
      setLoadingChannels(false);
    }
  }

  useEffect(() => {
    void loadChannels();
    const chInterval = setInterval(() => void loadChannels(), 12000);
    return () => clearInterval(chInterval);
  }, []);

  async function loadMessages(channelId: string, silent = false) {
    if (!channelId) return;
    if (!silent) setLoadingMessages(true);
    try {
      const list = await fetchChatMessages(channelId);
      setMessages(list);
      setSeenCounts(prev => ({ ...prev, [channelId]: list.length }));
    } catch {
      /* ignore transient poll error */
    } finally {
      if (!silent) setLoadingMessages(false);
    }
  }

  useEffect(() => {
    if (!activeId) return;
    void loadMessages(activeId, false);
    const interval = setInterval(() => void loadMessages(activeId, true), 4000);
    return () => clearInterval(interval);
  }, [activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeId]);

  const activeChannel = channels.find(c => c.id === activeId);
  const pinnedMsg = activeChannel?.pinnedMessageId
    ? messages.find(m => m.id === activeChannel.pinnedMessageId) ?? null
    : null;

  const grouped = useMemo(() => {
    const q = channelQuery.trim().toLowerCase();
    const filtered = q
      ? channels.filter(c => (c.name + ' ' + c.scopeValue + ' ' + c.description).toLowerCase().includes(q))
      : channels;
    const order: ChatChannel['scope'][] = ['common', 'class', 'group', 'project', 'year', 'stream'];
    return order.map(scope => ({
      scope,
      label: SCOPE_LABELS[scope],
      items: filtered.filter(c => c.scope === scope)
    }));
  }, [channels, channelQuery]);

  async function handleCopyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
      notify(`Invite code ${code} copied!`);
    } catch {
      notify(`Invite code: ${code}`);
    }
  }

  async function handleJoinByCode(e: React.FormEvent) {
    e.preventDefault();
    if (!joinCode.trim() || joining) return;
    setJoining(true);
    try {
      const ch = await joinChatByCode(joinCode.trim());
      setChannels(prev => (prev.some(x => x.id === ch.id) ? prev.map(x => (x.id === ch.id ? ch : x)) : [...prev, ch]));
      setActiveId(ch.id);
      setJoinCode('');
      notify(`Joined #${ch.name}!`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Invalid invite code.');
    } finally {
      setJoining(false);
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!activeId || !draft.trim() || sending) return;
    setSending(true);
    try {
      const msg = await postChatMessage({
        channelId: activeId,
        body: draft.trim(),
        replyToId: replyTo?.id ?? null
      });
      setMessages(prev => [...prev, msg]);
      setSeenCounts(prev => ({ ...prev, [activeId]: (prev[activeId] ?? 0) + 1 }));
      setDraft('');
      setReplyTo(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSending(false);
    }
  }

  async function handleCreateChannel(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      const ch = await createChatChannel({
        scope: newScope,
        scopeValue: newName.trim(),
        name: newName.trim(),
        description: newDesc.trim(),
        isPrivate: newPrivate
      });
      setChannels(prev => [...prev, ch]);
      setActiveId(ch.id);
      setNewName('');
      setNewDesc('');
      setCreatingChannel(false);
      notify(`Created #${ch.name} · Invite code: ${ch.inviteCode}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not create channel.');
    }
  }

  return (
    <div className="space-y-6">
      <Heading
        eyebrow="PEER COMMUNITY"
        title="Custom rooms & study groups."
        subtitle="Create a room, share its invite code with peers, or join someone else’s room."
        action={
          <button
            type="button"
            onClick={() => setCreatingChannel(true)}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors flex items-center gap-1.5"
          >
            <Plus size={14} />
            <span>Create Room</span>
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Channel Sidebar */}
        <Panel className="lg:col-span-4 !p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-white/10">
            <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users size={15} className="text-indigo-600 dark:text-indigo-400" />
              <span>Rooms</span>
            </span>
            <Badge tone="purple">{channels.length} active</Badge>
          </div>

          {/* Join by Invite Code */}
          <form onSubmit={handleJoinByCode} className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <KeyRound size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={joinCode}
                onChange={e => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Join via code (e.g. DSA-4F2A10)"
                className="w-full pl-7 pr-2.5 py-1.5 text-[11px] font-mono uppercase rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/20"
              />
            </div>
            <button
              type="submit"
              disabled={joining || joinCode.trim().length < 4}
              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[11px] font-semibold shrink-0"
            >
              {joining ? '…' : 'Join'}
            </button>
          </form>

          {/* Search channels */}
          <div className="relative">
            <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={channelQuery}
              onChange={e => setChannelQuery(e.target.value)}
              placeholder="Filter rooms…"
              className="w-full pl-7 pr-2.5 py-1.5 text-[11px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#101625]"
            />
          </div>

          {loadingChannels ? (
            <p className="text-xs text-slate-400 py-6 text-center">Loading rooms…</p>
          ) : (
            <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
              {grouped.map(group =>
                group.items.length === 0 ? null : (
                  <div key={group.scope} className="space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-2">
                      {group.label}
                    </p>
                    {group.items.map(ch => {
                      const isActive = ch.id === activeId;
                      const seen = seenCounts[ch.id];
                      const hasUnread = !isActive && seen !== undefined && ch.messageCount > seen;
                      return (
                        <button
                          type="button"
                          key={ch.id}
                          onClick={() => {
                            setActiveId(ch.id);
                            setReplyTo(null);
                          }}
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs transition-colors ${
                            isActive
                              ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {ch.isPrivate ? (
                              <Lock size={12} className="shrink-0 text-amber-500" />
                            ) : (
                              <Hash size={13} className="shrink-0 opacity-75" />
                            )}
                            <span className="truncate">{ch.name}</span>
                          </span>
                          <span className="flex items-center gap-1.5 ml-2 shrink-0">
                            {hasUnread && <span className="w-2 h-2 rounded-full bg-indigo-600" aria-label="Unread messages" />}
                            <span className="text-[10px] font-mono opacity-70">{ch.messageCount}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )
              )}
            </div>
          )}
        </Panel>

        {/* Message Feed & Composer */}
        <Panel className="lg:col-span-8 !p-0 flex flex-col min-h-[540px] max-h-[650px] overflow-hidden">
          {activeChannel ? (
            <>
              <div className="px-5 py-3.5 border-b border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-[#0c111d]">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    {activeChannel.isPrivate ? (
                      <Lock size={14} className="text-amber-500 shrink-0" />
                    ) : (
                      <Hash size={15} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                    )}
                    <strong className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {activeChannel.name}
                    </strong>
                    <Badge tone={activeChannel.isPrivate ? 'amber' : 'blue'}>
                      {activeChannel.isPrivate ? 'Private · Invite only' : activeChannel.scopeValue || activeChannel.scope}
                    </Badge>
                    {(activeChannel.memberCount ?? 0) > 0 && (
                      <span className="text-[10px] text-slate-400 font-medium">
                        {activeChannel.memberCount} {activeChannel.memberCount === 1 ? 'member' : 'members'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {activeChannel.description}
                  </p>
                </div>

                {/* Invite Code & Room Actions */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {activeChannel.inviteCode && (
                    <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/10">
                      <span className="text-[10px] font-mono font-bold text-indigo-600 dark:text-indigo-400 select-all">
                        {activeChannel.inviteCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyCode(activeChannel.inviteCode!)}
                        title="Copy invite code"
                        className="p-0.5 text-slate-400 hover:text-indigo-600"
                      >
                        {copiedCode === activeChannel.inviteCode ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                      </button>
                      {activeChannel.createdBy === currentUserId && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await regenerateChatInviteCode(activeChannel.id);
                              setChannels(prev =>
                                prev.map(c => (c.id === activeChannel.id ? { ...c, inviteCode: res.inviteCode } : c))
                              );
                              notify(`New invite code: ${res.inviteCode}`);
                            } catch (err) {
                              notify(err instanceof Error ? err.message : 'Could not regenerate code.');
                            }
                          }}
                          title="Regenerate invite code"
                          className="p-0.5 text-slate-400 hover:text-indigo-600"
                        >
                          <RefreshCw size={11} />
                        </button>
                      )}
                    </div>
                  )}

                  {activeChannel.createdBy === currentUserId && activeChannel.id !== 'chan-common' ? (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`Delete #${activeChannel.name}? All messages in this room will be removed.`)) return;
                        try {
                          await deleteChatChannel(activeChannel.id);
                          setChannels(prev => {
                            const next = prev.filter(c => c.id !== activeChannel.id);
                            setActiveId(next[0]?.id ?? '');
                            return next;
                          });
                          notify(`Deleted #${activeChannel.name}`);
                        } catch (err) {
                          notify(err instanceof Error ? err.message : 'Could not delete room.');
                        }
                      }}
                      title="Delete room"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 size={12} />
                    </button>
                  ) : activeChannel.isMember && activeChannel.id !== 'chan-common' ? (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await leaveChatChannel(activeChannel.id);
                          setChannels(prev => {
                            const next = prev.filter(c => c.id !== activeChannel.id);
                            setActiveId(next[0]?.id ?? '');
                            return next;
                          });
                          notify(`Left #${activeChannel.name}`);
                        } catch (err) {
                          notify(err instanceof Error ? err.message : 'Could not leave room.');
                        }
                      }}
                      title="Leave room"
                      className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 text-[10px] font-medium text-slate-500 hover:text-rose-600 flex items-center gap-1"
                    >
                      <LogOut size={11} />
                      <span>Leave</span>
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Pinned Message Banner */}
              {pinnedMsg && (
                <div className="px-5 py-2 bg-amber-50/80 dark:bg-amber-950/30 border-b border-amber-200/70 dark:border-amber-500/20 flex items-center justify-between gap-3 text-[11px]">
                  <div className="flex items-center gap-2 min-w-0 text-amber-900 dark:text-amber-200">
                    <Pin size={12} className="shrink-0 text-amber-600" />
                    <span className="truncate">
                      <strong>Pinned ({pinnedMsg.senderName}):</strong> {pinnedMsg.body}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await pinChatMessage(activeChannel.id, null);
                        setChannels(prev => prev.map(c => (c.id === activeChannel.id ? { ...c, pinnedMessageId: null } : c)));
                      } catch {
                        /* ignore */
                      }
                    }}
                    className="text-amber-700 dark:text-amber-300 hover:underline shrink-0"
                  >
                    Unpin
                  </button>
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {loadingMessages ? (
                  <p className="text-xs text-slate-400 py-10 text-center">Loading messages…</p>
                ) : messages.length === 0 ? (
                  <div className="py-12 text-center space-y-2">
                    <MessageSquare size={24} className="mx-auto text-slate-300 dark:text-slate-600" />
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No messages in #{activeChannel.name} yet. Start the conversation or share code{' '}
                      <strong className="font-mono text-indigo-600 dark:text-indigo-400">{activeChannel.inviteCode}</strong>!
                    </p>
                  </div>
                ) : (
                  messages.map(m => {
                    const isSelf = m.senderId === currentUserId;
                    const replied = m.replyToId ? messages.find(x => x.id === m.replyToId) : null;
                    return (
                      <div
                        key={m.id}
                        className="group p-3 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50/40 dark:bg-white/[0.03] hover:bg-slate-50 dark:hover:bg-white/[0.05] transition-colors space-y-1.5"
                      >
                        {replied && (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 pl-2.5 border-l-2 border-indigo-400 truncate">
                            Replying to <strong>{replied.senderName}</strong>: {replied.body}
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold flex items-center justify-center shrink-0">
                              {m.senderName.slice(0, 2).toUpperCase()}
                            </span>
                            <strong className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {m.senderName}
                            </strong>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                              {m.senderRoll}
                            </span>
                            {m.senderRole === 'Teacher' && <Badge tone="purple">Faculty</Badge>}
                            <span className="text-[10px] text-slate-400">
                              {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            {QUICK_EMOJIS.map(emoji => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={async () => {
                                  try {
                                    await toggleChatReaction(m.id, emoji);
                                    void loadMessages(activeChannel.id, true);
                                  } catch {
                                    /* ignore */
                                  }
                                }}
                                className="px-1 py-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-white/10 text-xs"
                                title={`React ${emoji}`}
                              >
                                {emoji}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => setReplyTo(m)}
                              title="Reply"
                              className="p-1 rounded text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                            >
                              <Reply size={13} />
                            </button>
                            {(activeChannel.createdBy === currentUserId || activeChannel.scope === 'common') && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await pinChatMessage(activeChannel.id, m.id);
                                    setChannels(prev =>
                                      prev.map(c => (c.id === activeChannel.id ? { ...c, pinnedMessageId: m.id } : c))
                                    );
                                    notify('Message pinned.');
                                  } catch (err) {
                                    notify(err instanceof Error ? err.message : 'Could not pin message.');
                                  }
                                }}
                                title="Pin message"
                                className="p-1 rounded text-slate-400 hover:text-amber-600"
                              >
                                <Pin size={13} />
                              </button>
                            )}
                            {isSelf && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await deleteChatMessage(m.id);
                                    setMessages(prev => prev.filter(x => x.id !== m.id));
                                  } catch (err) {
                                    notify(err instanceof Error ? err.message : 'Could not delete message.');
                                  }
                                }}
                                title="Delete message"
                                className="p-1 rounded text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed pl-8 whitespace-pre-wrap break-words">
                          {m.body}
                        </p>
                        {(m.reactions?.length ?? 0) > 0 && (
                          <div className="flex flex-wrap gap-1.5 pl-8 pt-1">
                            {m.reactions!.map(rx => (
                              <button
                                key={rx.emoji}
                                type="button"
                                onClick={async () => {
                                  await toggleChatReaction(m.id, rx.emoji);
                                  void loadMessages(activeChannel.id, true);
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border transition-colors ${
                                  rx.reactedByMe
                                    ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                                    : 'border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                <span>{rx.emoji}</span>
                                <span className="font-mono text-[10px]">{rx.count}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <form onSubmit={handleSend} className="p-3.5 border-t border-slate-100 dark:border-white/10 bg-white dark:bg-[#101625] space-y-2">
                {replyTo && (
                  <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/40 text-[11px] text-indigo-800 dark:text-indigo-200">
                    <span className="truncate">
                      Replying to <strong>{replyTo.senderName}</strong>: {replyTo.body}
                    </span>
                    <button type="button" onClick={() => setReplyTo(null)} className="ml-2 text-indigo-600">
                      <X size={12} />
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <input
                    value={draft}
                    onChange={e => setDraft(e.target.value)}
                    maxLength={1500}
                    placeholder={`Message #${activeChannel.name}…`}
                    className="flex-1 text-xs px-3.5 py-2.5"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
                  >
                    <Send size={13} />
                    <span>Send</span>
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="p-10 text-center text-xs text-slate-400">Select or create a room to start chatting.</div>
          )}
        </Panel>
      </div>

      {creatingChannel && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#101625] border border-slate-200 dark:border-white/10 shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Create Chat Room</h3>
              <button type="button" onClick={() => setCreatingChannel(false)} className="p-1 rounded-lg text-slate-400">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreateChannel} className="space-y-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Room category</label>
                <Select
                  label="Channel scope"
                  value={newScope}
                  onChange={v => setNewScope(v as typeof newScope)}
                  options={['group', 'project', 'class', 'year', 'stream']}
                  className="w-full text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Room name</label>
                <input
                  required
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  maxLength={40}
                  placeholder="e.g. DSA Finals Prep, Team Alpha"
                  className="w-full text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Topic / description</label>
                <input
                  value={newDesc}
                  onChange={e => setNewDesc(e.target.value)}
                  maxLength={160}
                  placeholder="Optional room purpose…"
                  className="w-full text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={newPrivate}
                  onChange={e => setNewPrivate(e.target.checked)}
                />
                <span>Private room (only people with the invite code can join)</span>
              </label>
              <p className="text-[11px] text-slate-400">
                A shareable invite code will be generated automatically when you create this room.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-white/10">
                <button type="button" onClick={() => setCreatingChannel(false)} className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
                  Create & get code
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
