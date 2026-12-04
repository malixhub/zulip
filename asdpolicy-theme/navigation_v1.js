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
