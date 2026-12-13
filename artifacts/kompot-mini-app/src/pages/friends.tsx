import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, ArrowUpRight, Check, Clock3, MessageCircle,
  MessageSquare, Plus, Search, Send, Sparkles, UserRoundPlus, Users, X,
} from "lucide-react";
import {
  getGetProfileQueryKey, getListFriendCandidatesQueryKey, getListFriendConversationsQueryKey,
  getListFriendMessagesQueryKey, getListFriendRequestsQueryKey, useGetProfile,
  useListFriendCandidates, useListFriendConversations, useListFriendMessages,
  useListFriendRequests, useRespondToFriendRequest, useSendFriendMessage,
  useSendFriendRequest,
} from "@workspace/api-client-react";
import type { FriendConversation, FriendMessage, Profile } from "@workspace/api-client-react";
import { AvatarFrameOverlay, BlockedAvatar, blockedBadge, halloweenBadge } from "@/components/profile-decorations";
import { useTelegram } from "@/components/telegram-provider";
import verifyBadge from "@assets/images_1787017731397.webp";
import testerBadge from "@assets/360_F_2026976967_WRp0hscntuBxCE4R1tyNkzYqQb3UOs97_1786992982051.jpg";
import bloggerBadge from "@assets/png-transparent-circle-blogger-theme-logo-business-nail-art-ra_1786992992043.png";
import { PremiumSupportBadge } from "@/components/premium-support-badge";

const EN_COPY = {
  brand: "Компот / people", heading: "Your circle", friends: "Friends", chats: "Chats",
  discover: "Invite", requests: "Requests", messages: "MESSAGES", unread: (count: number) => `${count} unread chats`,
  caughtUp: "All caught up", chatsCount: (count: number) => `${count} chats`, loading: "Loading",
  loadChatsError: "Chats could not be loaded.", loadPeopleError: "People could not be loaded.",
  loadRequestsError: "Requests could not be loaded.", retry: "Try again", emptyChats: "A good chat starts here",
  emptyChatsHint: "Find someone from Компот and say hello.", findPeople: "Find people",
  meetSomeone: "MEET SOMEONE NEW", searchHint: "Search the Компот crowd by username.",
  searchPlaceholder: "Search by @username", clearSearch: "Clear search", noMatches: "No matches yet",
  noPeople: "No new people to show", tryAnother: "Try another username.",
  checkBack: "Check back when more people join Компот.", incoming: "INCOMING",
  requestHint: "Pick the people you want in your circle.", newRequests: (count: number) => `${count} new`,
  noRequests: "Nothing waiting", noRequestsHint: "New friend requests will land here.",
  footer: "A little more Компот, together.", back: "Back to friends", online: "Online",
  bot: "Компот member", developer: "Developer", member: "Компот member", live: "Live updates",
  messagesCount: (xp: number, messages: number, rank: string) => `${rank} · ${xp} XP · ${messages} messages`,
  developerReadonly: "Developer announcements are read-only for this account.",
  loadingMessages: "Loading messages", messagesError: "Messages did not load",
  connectionPause: "Your connection may be taking a pause.", freshChat: "It’s a fresh chat",
  noAnnouncements: "There are no announcements here yet.", firstMessage: "Send a first message to get things moving.",
  youAreWriting: "You’re writing", checking: "Checking for new messages",
  chatUnavailable: "This chat is unavailable.", readonlyPlaceholder: "Announcements are read-only",
  messagePlaceholder: "Write a message…",
  emptySelection: "The circle is yours.", emptySelectionHint: "Pick a conversation, or find a new face to bring into Компот.",
  requestsCount: (count: number) => `${count} requests`, you: "You: ", botProfile: "Automated profile",
  startConversation: "Start a conversation", requestSent: "Request sent", wantsToConnect: "Wants to connect",
  inCircle: "In your circle", openChat: "Open chat", invite: "Invite", add: "Add",
  review: "Review", friend: "Friend", sent: "Sent", decline: (name: string) => `Decline ${name}`,
  accept: (name: string) => `Accept ${name}`, errorLoad: "Some friend data could not be loaded. Try again.",
  errorInvite: "Could not send the request. Please try again.",
  errorDecision: "Could not update this request. Please try again.",
  errorMessage: "Message not sent. Try again.",
};

const UK_COPY: typeof EN_COPY = {
  brand: "Компот / друзі", heading: "Твоє коло", friends: "Друзі", chats: "Чати",
  discover: "Запросити", requests: "Запити", messages: "ПОВІДОМЛЕННЯ",
  unread: (count) => `Непрочитані чати: ${count}`, caughtUp: "Усе прочитано",
  chatsCount: (count) => `${count} чатів`, loading: "Завантаження",
  loadChatsError: "Не вдалося завантажити чати.", loadPeopleError: "Не вдалося завантажити користувачів.",
  loadRequestsError: "Не вдалося завантажити запити.", retry: "Спробувати ще раз",
  emptyChats: "Тут почнеться гарна розмова", emptyChatsHint: "Знайди когось у Компоті та привітайся.",
  findPeople: "Знайти друзів", meetSomeone: "ЗНАЙДИ НОВИХ ДРУЗІВ",
  searchHint: "Шукай користувачів Компоту за іменем або ніком.",
  searchPlaceholder: "Пошук за @ніком", clearSearch: "Очистити пошук", noMatches: "Нікого не знайдено",
  noPeople: "Поки немає нових користувачів", tryAnother: "Спробуй інший нік.",
  checkBack: "Тут з'являться нові користувачі Компоту.", incoming: "ВХІДНІ ЗАПИТИ",
  requestHint: "Виріши, кого додати до друзів.", newRequests: (count) => `Нових: ${count}`,
  noRequests: "Запитів поки немає", noRequestsHint: "Нові запити в друзі з'являться тут.",
  footer: "Компот об'єднує друзів.", back: "Назад до друзів", online: "У мережі",
  bot: "Користувач Компоту", developer: "Розробник", member: "Користувач Компоту",
  live: "Оновлення наживо",
  messagesCount: (xp, messages, rank) => `${rank} · ${xp} XP · повідомлень: ${messages}`,
  developerReadonly: "Повідомлення розробника доступні лише для читання.",
  loadingMessages: "Завантаження повідомлень", messagesError: "Не вдалося завантажити повідомлення",
  connectionPause: "Перевір з'єднання та спробуй ще раз.", freshChat: "Це початок чату",
  noAnnouncements: "Тут поки немає повідомлень від розробника.",
  firstMessage: "Надішли перше повідомлення.", youAreWriting: "Ти пишеш",
  checking: "Перевіряємо нові повідомлення", chatUnavailable: "Цей чат недоступний.",
  readonlyPlaceholder: "Повідомлення розробника — лише для читання",
  messagePlaceholder: "Напиши повідомлення…",
  emptySelection: "Тут починається твоє коло.", emptySelectionHint: "Обери чат або знайди нових друзів у Компоті.",
  requestsCount: (count) => `Запитів: ${count}`, you: "Ти: ", botProfile: "Автоматичний профіль",
  startConversation: "Почати розмову", requestSent: "Запит надіслано", wantsToConnect: "Хоче додати тебе",
  inCircle: "У друзях", openChat: "Відкрити чат", invite: "Запросити", add: "Додати",
  review: "Переглянути", friend: "Друг", sent: "Надіслано",
  decline: (name) => `Відхилити запит від ${name}`, accept: (name) => `Прийняти запит від ${name}`,
  errorLoad: "Не вдалося завантажити частину даних друзів. Спробуй ще раз.",
  errorInvite: "Не вдалося надіслати запит. Спробуй ще раз.",
  errorDecision: "Не вдалося оновити запит. Спробуй ще раз.",
  errorMessage: "Не вдалося надіслати повідомлення. Спробуй ще раз.",
};

const PRESETS: Record<string, string> = {
  bot1: "https://api.dicebear.com/7.x/bottts/svg?seed=kompot1",
  warrior: "https://api.dicebear.com/7.x/adventurer/svg?seed=warrior1",
  wizard: "https://api.dicebear.com/7.x/adventurer/svg?seed=wizard99",
  alien: "https://api.dicebear.com/7.x/bottts/svg?seed=alien42",
  dragon: "https://api.dicebear.com/7.x/bottts/svg?seed=dragon52",
  ninja: "https://api.dicebear.com/7.x/adventurer/svg?seed=ninja88",
  ghost: "https://api.dicebear.com/7.x/lorelei/svg?seed=ghost77",
  crown: "https://api.dicebear.com/7.x/adventurer/svg?seed=crown100",
};

type Section = "chats" | "discover" | "requests";
type FriendsCopy = typeof EN_COPY;

function displayName(profile: Profile) {
  return profile.customUsername || profile.firstName || profile.username || "Friend";
}

function avatarUrl(profile: Profile) {
  return profile.photoUrl || (profile.avatarPreset ? PRESETS[profile.avatarPreset] : undefined);
}

function ProfileBadges({ profile, large = false }: { profile: Profile; large?: boolean }) {
  const size = large ? "h-[17px] w-[17px]" : "h-[14px] w-[14px]";
  return (
    <span className="ml-1 inline-flex items-center gap-1 align-middle" data-testid={`badges-profile-${profile.telegramId}`}>
      {profile.isVerified && <img src={verifyBadge} alt="Verified" title="Verified" className={`${size} rounded-full object-cover`} />}
      {profile.isPremium && <PremiumSupportBadge kind="premium" sizeClass={size} />}
      {profile.isSupporter && <PremiumSupportBadge kind="supporter" sizeClass={size} />}
      {profile.isTester && <img src={testerBadge} alt="Tester" title="Tester" className={`${size} rounded-full object-cover`} />}
      {profile.isBlogger && <img src={bloggerBadge} alt="Blogger" title="Blogger" className={`${size} rounded-full object-cover`} />}
      {profile.isHalloweenBadge && <img src={halloweenBadge} alt="Halloween" title="Halloween" className={`${size} rounded-full object-cover`} />}
      {profile.isBlocked && <img src={blockedBadge} alt="Blocked" title="Blocked" className={`${size} rounded-full object-contain`} />}
    </span>
  );
}

function Avatar({ profile, size = "md" }: { profile: Profile; size?: "sm" | "md" | "lg" }) {
  const dimensions = size === "lg" ? "h-[60px] w-[60px]" : size === "sm" ? "h-11 w-11" : "h-[50px] w-[50px]";
  return (
    <div className={`relative shrink-0 ${dimensions}`} data-testid={`avatar-profile-${profile.telegramId}`}>
      {profile.isBlocked ? <BlockedAvatar className="absolute inset-0 h-full w-full" /> : (
        <>
          <div className={`absolute overflow-hidden rounded-full bg-secondary ${profile.avatarFrame ? "inset-[5px]" : "inset-0"}`}>
            {avatarUrl(profile) ? <img src={avatarUrl(profile)} alt={displayName(profile)} className="h-full w-full object-cover" /> :
              <span className="flex h-full w-full items-center justify-center bg-[#e8e7dc] text-lg font-bold text-[#3c4e3a]">{displayName(profile).slice(0, 1).toUpperCase()}</span>}
          </div>
          <AvatarFrameOverlay avatarFrame={profile.avatarFrame} />
        </>
      )}
      {profile.isOnline && <span className="absolute bottom-0 right-0 z-20 h-[13px] w-[13px] rounded-full border-[3px] border-background bg-[#7cc596]" aria-label="Online" />}
    </div>
  );
}

function initialsName(profile: Profile) {
  return profile.username ? `@${profile.username}` : `ID ${profile.telegramId}`;
}

function timeLabel(date?: string | null) {
  if (!date) return "";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";
  const today = new Date();
  return parsed.toDateString() === today.toDateString()
    ? parsed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : parsed.toLocaleDateString([], { month: "short", day: "numeric" });
}

function LoadingRows() {
  return <div className="space-y-2.5 p-3" aria-label="Loading">
    {[0, 1, 2].map((row) => <div key={row} className="flex animate-pulse items-center gap-3 rounded-2xl p-2">
      <div className="h-12 w-12 rounded-full bg-secondary" />
      <div className="flex-1 space-y-2"><div className="h-3 w-2/5 rounded bg-secondary" /><div className="h-3 w-4/5 rounded bg-secondary" /></div>
    </div>)}
  </div>;
}

export default function FriendsPage() {
  const { user, language } = useTelegram();
  const words = language === "uk" ? UK_COPY : EN_COPY;
  const queryClient = useQueryClient();
  const telegramId = user?.id.toString() || "";
  const { data: self } = useGetProfile(telegramId, { query: { enabled: !!telegramId, queryKey: getGetProfileQueryKey(telegramId), refetchInterval: 7_000, retry: 1 } });
  const [section, setSection] = useState<Section>("chats");
  const [search, setSearch] = useState("");
  const [activePeer, setActivePeer] = useState<Profile | null>(null);
  const [draft, setDraft] = useState("");
  const [isWriting, setIsWriting] = useState(false);
  const [actionError, setActionError] = useState("");

  const conversationsQuery = useListFriendConversations({ telegramId }, {
    query: { enabled: !!telegramId, queryKey: getListFriendConversationsQueryKey({ telegramId }), refetchInterval: 7000, retry: 1 },
  });
  const requestsQuery = useListFriendRequests({ telegramId }, {
    query: { enabled: !!telegramId, queryKey: getListFriendRequestsQueryKey({ telegramId }), retry: 1 },
  });
  const candidatesQuery = useListFriendCandidates({ telegramId, search: search.trim() || undefined }, {
    query: { enabled: !!telegramId && section === "discover", queryKey: getListFriendCandidatesQueryKey({ telegramId, search: search.trim() || undefined }), retry: 1 },
  });
  const messageParams = { telegramId, peerTelegramId: activePeer?.telegramId || "" };
  const messagesQuery = useListFriendMessages(messageParams, {
    query: { enabled: !!telegramId && !!activePeer, queryKey: getListFriendMessagesQueryKey(messageParams), refetchInterval: 3000, retry: 1 },
  });

  const sendRequest = useSendFriendRequest();
  const respondRequest = useRespondToFriendRequest();
  const sendMessage = useSendFriendMessage();
  const conversations = conversationsQuery.data || [];
  const requests = requestsQuery.data || [];
  const messages = messagesQuery.data || [];
  const unreadTotal = conversations.filter((conversation) => conversation.unreadCount > 0).length;
  const activePeerUsername = (activePeer?.username ?? "").replace(/^@+/, "").toLowerCase();
  const activePeerIsSupportDeveloper = activePeerUsername === "ntytrl" || activePeerUsername === "dachik228";
  const readOnly = Boolean(activePeer?.isAdmin && activePeerUsername === "dev" && !self?.isAdmin);

  useEffect(() => {
    if (messagesQuery.isError || conversationsQuery.isError || requestsQuery.isError || candidatesQuery.isError) {
      setActionError(words.errorLoad);
    } else setActionError("");
  }, [messagesQuery.isError, conversationsQuery.isError, requestsQuery.isError, candidatesQuery.isError, words]);

  const refreshFriendLists = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: getListFriendConversationsQueryKey({ telegramId }) }),
    queryClient.invalidateQueries({ queryKey: getListFriendRequestsQueryKey({ telegramId }) }),
    queryClient.invalidateQueries({ queryKey: getListFriendCandidatesQueryKey({ telegramId }) }),
  ]);

  const handleInvite = (targetTelegramId: string) => {
    setActionError("");
    sendRequest.mutate({ data: { telegramId, targetTelegramId } }, {
      onSuccess: () => { void refreshFriendLists(); },
      onError: () => setActionError(words.errorInvite),
    });
  };

  const handleDecision = (requestId: number, accept: boolean) => {
    setActionError("");
    respondRequest.mutate({ requestId, data: { telegramId, accept } }, {
      onSuccess: () => { void refreshFriendLists(); },
      onError: () => setActionError(words.errorDecision),
    });
  };

  const handleSend = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !activePeer || readOnly || activePeer.isBot || sendMessage.isPending) return;
    setActionError("");
    sendMessage.mutate({ data: { telegramId, peerTelegramId: activePeer.telegramId, text } }, {
      onSuccess: () => {
        setDraft("");
        setIsWriting(false);
        void queryClient.invalidateQueries({ queryKey: getListFriendMessagesQueryKey(messageParams) });
        void queryClient.invalidateQueries({ queryKey: getListFriendConversationsQueryKey({ telegramId }) });
        void queryClient.invalidateQueries({ queryKey: getGetProfileQueryKey(telegramId) });
      },
      onError: () => setActionError(words.errorMessage),
    });
  };

  const selectConversation = (conversation: FriendConversation) => {
    setActivePeer(conversation.profile);
    setDraft("");
    setIsWriting(false);
  };

  const tabs: { id: Section; label: string; icon: typeof MessageCircle; count?: number }[] = [
    { id: "chats", label: words.chats, icon: MessageCircle, count: unreadTotal },
    { id: "discover", label: words.discover, icon: UserRoundPlus },
    { id: "requests", label: words.requests, icon: Users, count: requests.length },
  ];

  return (
    <main className="mx-auto flex h-full min-h-0 w-full max-w-6xl flex-col px-3 pb-safe pt-3 text-foreground sm:px-5 sm:pt-5" data-testid="page-friends">
      <header className="mb-4 flex shrink-0 items-end justify-between gap-3 px-1">
        <div>
          <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.22em] text-primary">{words.brand}</p>
          <h1 className="text-[26px] font-extrabold leading-none tracking-[-0.04em] sm:text-3xl">{words.heading}<span className="text-primary">.</span></h1>
        </div>
        <div className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-2 text-[11px] font-semibold text-muted-foreground">
          <span className="h-2 w-2 rounded-full bg-[#7cc596]" /> {words.chatsCount(conversations.length)}
        </div>
      </header>

      <div className="grid min-h-0 flex-1 overflow-hidden rounded-[24px] border border-border bg-card shadow-[0_18px_60px_rgba(0,0,0,0.10)] md:grid-cols-[minmax(280px,360px)_1fr]">
        <aside className={`${activePeer ? "hidden md:flex" : "flex"} min-h-0 flex-col border-border md:border-r`} aria-label={words.friends}>
          <nav className="grid grid-cols-3 gap-1 border-b border-border p-2.5" aria-label={words.friends}>
            {tabs.map(({ id, label: tabLabel, icon: Icon, count }) => (
              <button key={id} type="button" onClick={() => { setSection(id); setActivePeer(null); }} data-testid={`tab-friends-${id}`}
                className={`relative flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-2 text-[11px] font-bold transition-colors ${section === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}>
                <Icon className="h-3.5 w-3.5" />
                <span>{tabLabel}</span>
                {!!count && <span className={`min-w-4 rounded-full px-1 text-[9px] leading-4 ${section === id ? "bg-primary-foreground/20" : "bg-primary text-primary-foreground"}`}>{count > 99 ? "99+" : count}</span>}
              </button>
            ))}
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-none">
            {section === "chats" && (
              <section aria-label={words.chats}>
                <div className="flex items-center justify-between px-4 pb-2 pt-4">
                  <h2 className="text-xs font-extrabold tracking-wide">{words.messages}</h2>
                  <span className="text-[10px] text-muted-foreground">{unreadTotal ? words.unread(unreadTotal) : words.caughtUp}</span>
                </div>
                {conversationsQuery.isLoading ? <LoadingRows /> : conversationsQuery.isError ? (
                  <div className="m-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
                    <p className="mb-3 text-muted-foreground">{words.loadChatsError}</p>
                    <button type="button" onClick={() => void conversationsQuery.refetch()} data-testid="button-retry-chats" className="font-bold text-primary">{words.retry}</button>
                  </div>
                ) : conversations.length === 0 ? (
                  <div className="mx-3 mt-2 rounded-2xl border border-dashed border-border bg-background/40 px-4 py-7 text-center" data-testid="empty-friends-chats">
                    <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary"><MessageSquare className="h-5 w-5" /></div>
                    <p className="text-sm font-bold">{words.emptyChats}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{words.emptyChatsHint}</p>
                    <button onClick={() => setSection("discover")} className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-primary" data-testid="button-find-first-friend">{words.findPeople} <ArrowUpRight className="h-3 w-3" /></button>
                  </div>
                ) : conversations.map((conversation) => (
                  <ConversationRow key={conversation.profile.telegramId} conversation={conversation} words={words}
                    selected={activePeer?.telegramId === conversation.profile.telegramId} onSelect={() => selectConversation(conversation)} />
                ))}
              </section>
            )}

            {section === "discover" && (
              <section aria-label="Find people">
                <div className="px-4 pb-3 pt-4">
                  <h2 className="text-xs font-extrabold tracking-wide">{words.meetSomeone}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">{words.searchHint}</p>
                  <label className="mt-3 flex h-10 items-center gap-2 rounded-xl border border-border bg-background px-3 focus-within:border-primary/60">
                    <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={words.searchPlaceholder}
                      aria-label={words.searchHint} data-testid="input-friends-search" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
                    {search && <button onClick={() => setSearch("")} aria-label={words.clearSearch} data-testid="button-clear-friends-search"><X className="h-4 w-4 text-muted-foreground" /></button>}
                  </label>
                </div>
                {candidatesQuery.isLoading ? <LoadingRows /> : candidatesQuery.isError ? (
                  <div className="m-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
                    <p className="mb-3 text-muted-foreground">{words.loadPeopleError}</p>
                    <button type="button" onClick={() => void candidatesQuery.refetch()} data-testid="button-retry-candidates" className="font-bold text-primary">{words.retry}</button>
                  </div>
                ) : !candidatesQuery.data?.length ? (
                  <div className="mx-3 rounded-2xl border border-dashed border-border px-4 py-7 text-center" data-testid="empty-friends-candidates">
                    <p className="text-sm font-bold">{search ? words.noMatches : words.noPeople}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{search ? words.tryAnother : words.checkBack}</p>
                  </div>
                ) : candidatesQuery.data.map((candidate) => (
                  <CandidateRow key={candidate.profile.telegramId} profile={candidate.profile} relationship={candidate.relationship} words={words}
                    pending={sendRequest.isPending && sendRequest.variables?.data.targetTelegramId === candidate.profile.telegramId}
                    onInvite={() => handleInvite(candidate.profile.telegramId)}
                     onOpen={self?.isAdmin || candidate.profile.isAdmin || ["ntytrl", "dachik228"].includes((candidate.profile.username ?? "").replace(/^@+/, "").toLowerCase()) ? () => setActivePeer(candidate.profile) : undefined}
                    onIncoming={() => setSection("requests")} />
                ))}
              </section>
            )}

            {section === "requests" && (
              <section aria-label="Incoming friend requests">
                <div className="flex items-center justify-between px-4 pb-2 pt-4">
                  <div><h2 className="text-xs font-extrabold tracking-wide">{words.incoming}</h2><p className="mt-1 text-xs text-muted-foreground">{words.requestHint}</p></div>
                  {requests.length > 0 && <span className="rounded-full bg-primary/10 px-2 py-1 text-[10px] font-bold text-primary">{words.newRequests(requests.length)}</span>}
                </div>
                {requestsQuery.isLoading ? <LoadingRows /> : requestsQuery.isError ? (
                  <div className="m-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
                    <p className="mb-3 text-muted-foreground">{words.loadRequestsError}</p>
                    <button type="button" onClick={() => void requestsQuery.refetch()} data-testid="button-retry-requests" className="font-bold text-primary">{words.retry}</button>
                  </div>
                ) : requests.length === 0 ? (
                  <div className="mx-3 mt-2 rounded-2xl border border-dashed border-border px-4 py-7 text-center" data-testid="empty-friends-requests">
                    <p className="text-sm font-bold">{words.noRequests}</p><p className="mt-1 text-xs text-muted-foreground">{words.noRequestsHint}</p>
                  </div>
                ) : requests.map((request) => (
                  <RequestRow key={request.id} request={request} words={words} busy={respondRequest.isPending && respondRequest.variables?.requestId === request.id}
                    onDecision={(accept) => handleDecision(request.id, accept)} />
                ))}
              </section>
            )}
            {actionError && <div role="alert" className="mx-3 my-3 rounded-xl border border-destructive/25 bg-destructive/5 px-3 py-2 text-xs text-destructive" data-testid="status-friends-error">{actionError}</div>}
          </div>
          <div className="hidden items-center justify-between border-t border-border px-4 py-3 md:flex">
            <span className="text-[10px] text-muted-foreground">{words.footer}</span><Sparkles className="h-3.5 w-3.5 text-primary" />
          </div>
        </aside>

        <section className={`${activePeer ? "flex" : "hidden md:flex"} min-h-0 flex-col bg-background/35`} aria-label={words.chats}>
          {activePeer ? (
            <>
              <header className="flex shrink-0 items-center gap-3 border-b border-border px-3 py-3 sm:px-5">
                <button className="grid h-9 w-9 shrink-0 place-items-center rounded-xl hover:bg-secondary md:hidden" onClick={() => setActivePeer(null)} aria-label={words.back} data-testid="button-back-friends"><ArrowLeft className="h-4 w-4" /></button>
                <Avatar profile={activePeer} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-extrabold" data-testid={`text-chat-name-${activePeer.telegramId}`}>{displayName(activePeer)}<ProfileBadges profile={activePeer} /></div>
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <span>{initialsName(activePeer)}</span><span>·</span>
                    <span className="inline-flex items-center gap-1">{activePeer.isOnline ? <><span className="h-1.5 w-1.5 rounded-full bg-[#7cc596]" />{words.online}</> : activePeer.isBot ? words.bot : activePeer.isAdmin || activePeerIsSupportDeveloper ? words.developer : words.member}</span>
                  </div>
                </div>
                <div className="hidden items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1.5 text-[10px] font-medium text-muted-foreground sm:flex">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#7cc596]" /> {words.live}
                </div>
              </header>
              <div className="flex shrink-0 items-center gap-3 border-b border-border/70 px-4 py-3 sm:px-6">
                <Avatar profile={activePeer} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold">{displayName(activePeer)}<ProfileBadges profile={activePeer} /></p>
                  <p className="truncate text-[10px] text-muted-foreground">{words.messagesCount(activePeer.xp, activePeer.messageCount, activePeer.rank)}</p>
                </div>
              </div>

              {readOnly && <div className="border-b border-border bg-primary/[0.06] px-4 py-2 text-center text-[11px] text-muted-foreground" data-testid="status-developer-readonly">{words.developerReadonly}</div>}

              <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6" data-testid="list-friend-messages">
                {messagesQuery.isLoading ? (
                  <div className="mx-auto mt-8 max-w-xs space-y-3" aria-label={words.loadingMessages}>
                    <div className="h-10 w-2/3 animate-pulse rounded-2xl bg-secondary" /><div className="ml-auto h-12 w-3/5 animate-pulse rounded-2xl bg-primary/15" />
                  </div>
                ) : messagesQuery.isError ? (
                  <div className="mx-auto mt-10 max-w-sm rounded-2xl border border-destructive/25 bg-card p-5 text-center" data-testid="status-messages-error">
                    <p className="text-sm font-bold">{words.messagesError}</p><p className="mt-1 text-xs text-muted-foreground">{words.connectionPause}</p>
                    <button onClick={() => void messagesQuery.refetch()} className="mt-3 text-xs font-bold text-primary" data-testid="button-retry-messages">{words.retry}</button>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="mx-auto mt-12 max-w-xs text-center" data-testid="empty-friend-messages">
                    <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-[18px] bg-primary/10 text-primary"><MessageCircle className="h-5 w-5" /></div>
                    <p className="text-sm font-bold">{words.freshChat}</p>
                    {!activePeer.isBot && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{readOnly ? words.noAnnouncements : words.firstMessage}</p>}
                  </div>
                ) : (
                  <div className="mx-auto flex max-w-2xl flex-col gap-2.5">
                    {messages.map((message) => <MessageBubble key={message.id} message={message} />)}
                    {isWriting && !readOnly && <div className="animate-slide-in flex items-center gap-2 self-end rounded-2xl rounded-br-md bg-primary/10 px-3 py-2 text-[11px] text-muted-foreground" data-testid="status-you-are-writing"><span className="flex gap-0.5"><i className="h-1 w-1 animate-pulse rounded-full bg-primary" /><i className="h-1 w-1 animate-pulse rounded-full bg-primary [animation-delay:120ms]" /><i className="h-1 w-1 animate-pulse rounded-full bg-primary [animation-delay:240ms]" /></span>{words.youAreWriting}</div>}
                  </div>
                )}
                {messagesQuery.isFetching && !messagesQuery.isLoading && <div className="mt-2 flex justify-center"><span className="text-[9px] text-muted-foreground">{words.checking}</span></div>}
              </div>

              {activePeer.isBot && !readOnly ? (
                <div role="status" className="border-t border-border px-4 py-4 text-center text-[11px] font-medium text-muted-foreground" data-testid="status-chat-unavailable">{words.chatUnavailable}</div>
              ) : <form onSubmit={handleSend} className="flex shrink-0 items-end gap-2 border-t border-border bg-card/70 px-3 py-3 pb-[calc(env(safe-area-inset-bottom)+12px)] sm:px-5">
                <textarea value={draft} onChange={(event) => { setDraft(event.target.value); setIsWriting(Boolean(event.target.value.trim())); }} onBlur={() => setIsWriting(false)}
                  onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }}
                  placeholder={readOnly ? words.readonlyPlaceholder : words.messagePlaceholder} maxLength={4000} rows={1}
                  disabled={readOnly} aria-label={words.messagePlaceholder} data-testid="input-friend-message"
                  className="max-h-28 min-h-11 flex-1 resize-none rounded-2xl border border-border bg-background px-4 py-3 text-sm outline-none placeholder:text-muted-foreground focus:border-primary/50 disabled:cursor-not-allowed disabled:opacity-50" />
                <button type="submit" disabled={!draft.trim() || sendMessage.isPending || readOnly} aria-label="Send message" data-testid="button-send-friend-message"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground transition-transform hover:scale-[1.03] disabled:cursor-not-allowed disabled:opacity-40">
                  {sendMessage.isPending ? <span className="h-4 w-4 animate-pulse rounded-full border-2 border-primary-foreground/50 border-t-primary-foreground" /> : <Send className="h-4 w-4" />}
                </button>
              </form>}
            </>
          ) : (
            <div className="hidden h-full flex-col items-center justify-center px-8 text-center md:flex" data-testid="empty-friends-selection">
              <div className="relative mb-5 grid h-[82px] w-[82px] place-items-center rounded-[28px] border border-primary/15 bg-primary/[0.08] text-primary">
                <MessageCircle className="h-9 w-9" /><span className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full border-4 border-background bg-[#d9a25e] text-[10px] font-black text-[#332213]">+</span>
              </div>
              <p className="text-lg font-extrabold tracking-tight">{words.emptySelection}</p>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">{words.emptySelectionHint}</p>
              <div className="mt-5 flex gap-2">
                <button onClick={() => setSection("discover")} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground" data-testid="button-discover-people"><UserRoundPlus className="h-3.5 w-3.5" /> {words.findPeople}</button>
                {requests.length > 0 && <button onClick={() => setSection("requests")} className="rounded-xl border border-border px-4 py-2.5 text-xs font-bold" data-testid="button-view-requests">{words.requestsCount(requests.length)}</button>}
              </div>
            </div>
          )}
          {activePeer && actionError && <div role="alert" className="shrink-0 border-t border-destructive/20 bg-destructive/5 px-4 py-2 text-xs text-destructive" data-testid="status-chat-error">{actionError}</div>}
        </section>
      </div>
    </main>
  );
}

function ConversationRow({ conversation, selected, onSelect, words }: { conversation: FriendConversation; selected: boolean; onSelect: () => void; words: FriendsCopy }) {
  const { profile, lastMessage, unreadCount } = conversation;
  return (
    <button type="button" onClick={onSelect} data-testid={`button-open-conversation-${profile.telegramId}`}
      className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-secondary/60 ${selected ? "bg-secondary/70" : ""}`}>
      <Avatar profile={profile} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-bold" data-testid={`text-conversation-name-${profile.telegramId}`}>{displayName(profile)}<ProfileBadges profile={profile} /></span>
          <span className="shrink-0 text-[9px] text-muted-foreground">{timeLabel(lastMessage?.createdAt)}</span>
        </span>
        <span className="mt-1 flex items-center justify-between gap-2">
          <span className={`truncate text-xs ${unreadCount ? "font-semibold text-foreground" : "text-muted-foreground"}`} data-testid={`text-conversation-preview-${profile.telegramId}`}>
            {profile.isBot ? words.botProfile : lastMessage ? `${lastMessage.isMine ? words.you : ""}${lastMessage.text}` : words.startConversation}
          </span>
          {unreadCount > 0 && <span className="grid h-[19px] min-w-[19px] shrink-0 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground" data-testid={`badge-unread-${profile.telegramId}`}>{unreadCount > 99 ? "99+" : unreadCount}</span>}
        </span>
      </span>
    </button>
  );
}

function CandidateRow({ profile, relationship, pending, onInvite, onOpen, onIncoming, words }: { profile: Profile; relationship: "none" | "sent" | "received" | "friend"; pending: boolean; onInvite: () => void; onOpen?: () => void; onIncoming: () => void; words: FriendsCopy }) {
  const stateText = relationship === "sent" ? words.requestSent : relationship === "received" ? words.wantsToConnect : relationship === "friend" ? words.inCircle : "";
  return (
    <div className="flex items-center gap-3 px-4 py-3 hover:bg-secondary/30" data-testid={`row-friend-candidate-${profile.telegramId}`}>
      <button onClick={onOpen} disabled={!onOpen} className="shrink-0 disabled:cursor-default" aria-label={onOpen ? `Open ${displayName(profile)}` : displayName(profile)} data-testid={`button-open-candidate-${profile.telegramId}`}><Avatar profile={profile} /></button>
      <button onClick={onOpen} disabled={!onOpen} className="min-w-0 flex-1 text-left disabled:cursor-default" data-testid={`text-candidate-${profile.telegramId}`}>
        <span className="block truncate text-sm font-bold">{displayName(profile)}<ProfileBadges profile={profile} /></span>
        <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">{stateText || initialsName(profile)}</span>
      </button>
      {profile.isAdmin && onOpen ? (
        <button onClick={onOpen} className="rounded-lg bg-secondary px-2.5 py-2 text-[10px] font-semibold" data-testid={`button-open-developer-chat-${profile.telegramId}`}>{words.openChat}</button>
      ) : relationship === "none" ? (
        <button onClick={onInvite} disabled={pending} aria-label={`Add ${displayName(profile)}`} data-testid={`button-invite-${profile.telegramId}`}
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-3 text-[11px] font-bold text-primary-foreground disabled:opacity-50">
          {pending ? <span className="h-3.5 w-3.5 animate-pulse rounded-full border-2 border-primary-foreground/50" /> : <Plus className="h-3.5 w-3.5" />}
          {profile.isBot ? words.add : words.invite}
        </button>
      ) : relationship === "received" ? (
        <button onClick={onIncoming} className="rounded-lg bg-secondary px-2.5 py-2 text-[10px] font-semibold text-muted-foreground" data-testid={`button-review-request-${profile.telegramId}`}>{words.review}</button>
      ) : relationship === "friend" ? (
        <span className="flex items-center gap-1 rounded-lg bg-[#7cc596]/10 px-2.5 py-2 text-[10px] font-semibold text-[#7cc596]"><Check className="h-3 w-3" /> {words.friend}</span>
      ) : <span className="rounded-lg bg-secondary px-2.5 py-2 text-[10px] font-semibold text-muted-foreground"><Clock3 className="mr-1 inline h-3 w-3" />{words.sent}</span>}
    </div>
  );
}

function RequestRow({ request, busy, onDecision, words }: { request: { id: number; profile: Profile; createdAt: string }; busy: boolean; onDecision: (accept: boolean) => void; words: FriendsCopy }) {
  const { profile } = request;
  return (
    <div className="flex items-center gap-3 px-4 py-3" data-testid={`row-friend-request-${request.id}`}>
      <Avatar profile={profile} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold" data-testid={`text-request-name-${request.id}`}>{displayName(profile)}<ProfileBadges profile={profile} /></p>
        <p className="truncate text-[10px] text-muted-foreground">{initialsName(profile)} · {timeLabel(request.createdAt)}</p>
      </div>
      <button onClick={() => onDecision(false)} disabled={busy} aria-label={words.decline(displayName(profile))} data-testid={`button-decline-request-${request.id}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border text-muted-foreground hover:bg-secondary disabled:opacity-50"><X className="h-4 w-4" /></button>
      <button onClick={() => onDecision(true)} disabled={busy} aria-label={words.accept(displayName(profile))} data-testid={`button-accept-request-${request.id}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground disabled:opacity-50">{busy ? <span className="h-3.5 w-3.5 animate-pulse rounded-full border-2 border-primary-foreground/50" /> : <Check className="h-4 w-4" />}</button>
    </div>
  );
}

function MessageBubble({ message }: { message: FriendMessage }) {
  return (
    <div className={`animate-slide-in flex max-w-[88%] flex-col ${message.isMine ? "self-end" : "self-start"}`} data-testid={`message-friend-${message.id}`}>
      <div className={`whitespace-pre-wrap break-words rounded-[18px] px-3.5 py-2.5 text-sm leading-relaxed ${message.isMine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md border border-border bg-card"}`}>{message.text}</div>
      <span className={`mt-1 px-1 text-[9px] text-muted-foreground ${message.isMine ? "text-right" : ""}`} data-testid={`text-message-time-${message.id}`}>{timeLabel(message.createdAt)}</span>
    </div>
  );
}
