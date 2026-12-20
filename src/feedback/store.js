// A small external store lets any page report an explicit user action.
let items = []
let question = null
let seq = 0
const listeners = new Set()
const publish = () => listeners.forEach(fn => fn())
export const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn) }
export const getToasts = () => items
export const getQuestion = () => question

function notify(type, message, options = {}) {
    const text = String(message ?? "").trim()
    if (!text) return null
    const found = options.id ? items.find(x => x.id === options.id) :
        items.find(x => !x.closing && x.type === type && x.message === text)
    const item = {
        id: found?.id ?? options.id ?? ++seq,
        type, message: text,
        title: options.title ?? null,
        celebrate: options.celebrate === true,
        duration: type === "loading" ? null : options.duration ?? (type === "error" ? 7000 : type === "warning" ? 6000 : 4500),
        version: ++seq,
    }
    items = found ? items.map(x => x.id === item.id ? item : x) : [...items, item]
    // Limit the stack without discarding an active progress toast.
    while (items.length > 5) {
        const index = items.findIndex(x => x.type !== "loading" && x.id !== item.id)
        items = items.filter((_, i) => i !== (index < 0 ? 0 : index))
    }
    publish()
    return item.id
}
function dismiss(id) {
    const current = items.find(x => x.id === id)
    if (!current || current.closing) return
    items = items.map(x => x.id === id ? { ...x, closing: true } : x)
    publish()
    setTimeout(() => {
        items = items.filter(x => !(x.id === id && x.closing))
        publish()
    }, 180)
}
export const toast = {
    success: (message, options) => notify("success", message, options),
    error: (message, options) => notify("error", message, options),
    warning: (message, options) => notify("warning", message, options),
    info: (message, options) => notify("info", message, options),
    loading: (message, options) => notify("loading", message, options),
    dismiss,
}
function ask(type, message, options = {}) {
    // A double click must never stack destructive confirmation dialogs.
    if (question) return Promise.resolve(type === "prompt" ? null : false)
    return new Promise(resolve => {
        question = { id: ++seq, type, message, ...options, resolve }
        publish()
    })
}
export const confirmAction = (message, options) => ask("confirm", message, options)
export const promptText = (message, initial = "", options = {}) => ask("prompt", message, { ...options, initial })
export function answerQuestion(id, decision) {
    if (question?.id !== id) return
    const pending = question
    question = null
    publish()
    pending.resolve(decision)
}
export function clearFeedback() {
    items = []
    if (question) {
        const pending = question
        question = null
        pending.resolve(pending.type === "prompt" ? null : false)
    }
    publish()
}
export async function copyText(value, message = "Copied to clipboard.") {
    try {
        await navigator.clipboard.writeText(value)
        toast.success(message)
        return true
    } catch {
        toast.warning("Could not copy automatically. Select and copy the text manually.")
        return false
    }
}
