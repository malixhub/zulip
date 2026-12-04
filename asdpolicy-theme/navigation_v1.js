/*
 * ASDPolicy navigation experiment.
 * Move Recent conversations to first position and Inbox to last.
 * Keep Inbox working, but display its label struck through.
 * Designed for Zulip 13.x's #left-sidebar-navigation-list.
 */
(() => {
    "use strict";
    let pending = false;

    function reorder() {
        pending = false;
        const list = document.getElementById("left-sidebar-navigation-list");
        if (!list) return;
        const items = Array.from(list.children).filter((node) => node.matches("li.top_left_row"));
        const find = (name, className) => items.find((item) => {
            const href = item.querySelector("a[href]")?.getAttribute("href") || "";
            const label = item.querySelector(".left-sidebar-navigation-label")?.textContent?.trim().toLowerCase() || "";
            return item.classList.contains(className) || label === name || href === "#" + name.replaceAll(" ", "_");
        });
        const recent = find("recent conversations", "top_left_recent");
        const inbox = find("inbox", "top_left_inbox");
        if (recent && list.firstElementChild !== recent) list.insertBefore(recent, list.firstElementChild);
        if (inbox) {
            inbox.classList.add("asdpolicy-retired-inbox");
            if (list.lastElementChild !== inbox) list.append(inbox);
        }
    }

    function schedule() {
        if (pending) return;
        pending = true;
        window.requestAnimationFrame(reorder);
    }

    const observer = new MutationObserver(schedule);
    observer.observe(document.documentElement, {childList: true, subtree: true});
    window.addEventListener("load", schedule);
    schedule();
})();

/* Keep the sidebar flat for channels whose native navigation targets
 * general chat and whose visible topic list contains no named topics. */
(() => {
    "use strict";
    let pending = false;
    function refresh() {
        pending = false;
        const ids = new Set();
        for (const row of document.querySelectorAll("#left-sidebar li.narrow-filter[data-stream-id]")) {
            const link = row.querySelector(":scope > .channel-header a.subscription_block");
            const button = row.querySelector(":scope > .channel-header .channel-new-topic-button");
            const topics = Array.from(row.querySelectorAll(":scope > .topic-list li[data-topic-name]"));
            const href = link?.getAttribute("href") || "";
            const emptyTarget = /\/topic\/(?:$|\/|\(general.20chat\)|general.20chat)/i.test(href);
            const onlyEmpty = topics.every(t => t.getAttribute("data-topic-name") === "");
            const flat = onlyEmpty && (emptyTarget || (button?.getAttribute("data-tippy-content") === "New message" && topics.length > 0));
            row.classList.toggle("asdpolicy-topicless-channel", flat);
            if (flat) ids.add(row.dataset.streamId);
        }
        for (const header of document.querySelectorAll(".message_header_stream[data-stream-id][data-topic-name]")) {
            header.classList.toggle("asdpolicy-topicless-header", ids.has(header.dataset.streamId) && header.dataset.topicName === "");
        }
    }
    function schedule() {
        if (pending) return;
        pending = true;
        requestAnimationFrame(refresh);
    }
    new MutationObserver(schedule).observe(document.documentElement, {childList:true, subtree:true, attributes:true, attributeFilter:["href","data-topic-name","data-tippy-content"]});
    window.addEventListener("hashchange", schedule);
    window.addEventListener("load", schedule);
    schedule();
})();

/* Non-sticky opening date divider for a single channel's general chat.
 * The sticky header's date changes while scrolling; obtain the first
 * rendered message's actual timestamp instead. */
(() => {
    "use strict";
    const dates = new Map();
    let pending = false;
    function dateFor(id) {
        if (!dates.has(id)) {
            const request = fetch("/json/messages/" + encodeURIComponent(id), {credentials:"same-origin"})
                .then(r => { if (!r.ok) throw new Error("Message date unavailable"); return r.json(); })
                .then(data => {
                    const timestamp = Number(data.message?.timestamp);
                    if (!Number.isFinite(timestamp) || timestamp <= 0) throw new Error("Invalid timestamp");
                    return new Date(timestamp * 1000);
                }).catch(() => null);
            dates.set(id, request);
            if (dates.size > 250) dates.delete(dates.keys().next().value);
        }
        return dates.get(id);
    }
    function activeChannel() {
        return location.hash.match(/^#narrow\/channel\/(\d+)(?:-|\/|$)/)?.[1];
    }
    function reconcile() {
        pending = false;
        const channel = activeChannel();
        for (const group of document.querySelectorAll(".message-feed .recipient_row")) {
            const header = group.querySelector(":scope > .message_header_stream");
            const first = group.querySelector(":scope > .message_row[data-message-id]");
            const eligible = Boolean(channel && header?.dataset.streamId === channel && header.dataset.topicName === "" && first);
            if (!eligible) {
                group.classList.remove("asdpolicy-opening-date-ready");
                continue;
            }
            const id = first.dataset.messageId;
            const existing = first.querySelector(":scope > .message_feed_divider:not(.asdpolicy-opening-date) .date-divider-content");
            for (const old of group.querySelectorAll(".asdpolicy-opening-date")) {
                if (old.parentElement !== first || existing) old.remove();
            }
            if (existing || first.querySelector(":scope > .asdpolicy-opening-date")) {
                group.classList.add("asdpolicy-opening-date-ready");
                continue;
            }
            group.classList.remove("asdpolicy-opening-date-ready");
            if (!/^\d+$/.test(id) || first.classList.contains("locally-echoed")) continue;
            if (first.dataset.asdpolicyDateRequested === id) continue;
            first.dataset.asdpolicyDateRequested = id;
            dateFor(id).then(date => {
                if (!date || !first.isConnected || activeChannel() !== channel ||
                    group.querySelector(":scope > .message_row[data-message-id]") !== first) {
                    delete first.dataset.asdpolicyDateRequested;
                    return;
                }
                if (first.querySelector(":scope > .message_feed_divider .date-divider-content")) {
                    group.classList.add("asdpolicy-opening-date-ready");
                    return;
                }
                const divider = document.createElement("div");
                divider.className = "message_feed_divider no-select asdpolicy-opening-date";
                const content = document.createElement("div");
                content.className = "date-divider-content";
                const button = document.createElement("span");
                button.className = "scroll-to-time";
                button.setAttribute("role", "button");
                button.tabIndex = 0;
                const label = document.createElement("span");
                label.className = "date_row_text timerender-content";
                const now = new Date();
                const yesterday = new Date(now);
                yesterday.setDate(now.getDate() - 1);
                const locale = document.documentElement.lang || "en";
                label.textContent = date.toDateString() === now.toDateString() ? "Today" :
                    date.toDateString() === yesterday.toDateString() ? "Yesterday" :
                    new Intl.DateTimeFormat(locale, {month:"short", day:"numeric", ...(date.getFullYear() !== now.getFullYear() ? {year:"numeric"} : {})}).format(date);
                label.setAttribute("data-tippy-content", new Intl.DateTimeFormat(locale, {dateStyle:"full"}).format(date));
                button.append(label);
                content.append(button);
                const nativeDivider = first.querySelector(":scope > .message_feed_divider:not(.asdpolicy-opening-date)");
                if (nativeDivider) {
                    nativeDivider.append(content);
                } else {
                    divider.append(content);
                    first.prepend(divider);
                }
                group.classList.add("asdpolicy-opening-date-ready");
            });
        }
    }
    function schedule() {
        if (pending) return;
        pending = true;
        requestAnimationFrame(reconcile);
    }
    new MutationObserver(schedule).observe(document.documentElement, {childList:true, subtree:true});
    window.addEventListener("hashchange", schedule);
    window.addEventListener("load", schedule);
    schedule();
})();
