import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"
import { createPortal } from "react-dom"
import { CheckCircle2, Info, AlertTriangle, XCircle, LoaderCircle, Trophy, X } from "lucide-react"
import { toast, subscribe, getToasts, getQuestion, answerQuestion } from "./store"
import "./feedback.css"

const EMPTY = []
const icons = { success: CheckCircle2, error: XCircle, warning: AlertTriangle, info: Info, loading: LoaderCircle }
const titles = { success: "Success", error: "Something went wrong", warning: "Attention", info: "Information", loading: "Working" }

function ToastCard({ item }) {
    const [paused, setPaused] = useState(false)
    const [focused, setFocused] = useState(false)
    const Icon = item.celebrate ? Trophy : icons[item.type]
    useEffect(() => {
        if (paused || focused || item.closing || item.duration === null) return
        const timer = setTimeout(() => toast.dismiss(item.id), item.duration)
        return () => clearTimeout(timer)
    }, [item, paused, focused])
    return <div className={"cs-toast " + (item.closing ? "cs-toast-closing " : "") + "cs-toast-" + item.type}
        onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}
        onFocus={() => setFocused(true)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false) }}>
        {item.celebrate && <div className="cs-toast-confetti" aria-hidden="true">{Array.from({length: 18}, (_, i) =>
            <i key={i} style={{"--particle-x": `${Math.cos(i * 2.4) * (70 + i % 4 * 30)}px`, "--particle-y": `${40 + i % 6 * 19}px`, "--particle-r": `${180 + i * 43}deg`, "--particle-color": ["#fbbf24","#34d399","#818cf8","#fb7185"][i%4]}}/>
        )}</div>}
        <Icon size={20} aria-hidden="true" className={"cs-toast-icon " + (item.type === "loading" ? "cs-toast-spin" : "")}/>
        <div className="cs-toast-copy" role={item.type === "error" ? "alert" : "status"} aria-atomic="true">
            <strong>{item.title || (item.celebrate ? "Achievement unlocked" : titles[item.type])}</strong>
            <p>{item.message}</p>
        </div>
        <button type="button" aria-label="Dismiss notification" className="cs-toast-close" onClick={() => toast.dismiss(item.id)}><X size={16}/></button>
    </div>
}

function Dialog({ question }) {
    const ref = useRef(null)
    const inputRef = useRef(null)
    const cancelRef = useRef(null)
    const [value, setValue] = useState(question.initial ?? "")
    const prompt = question.type === "prompt"
    const cancel = () => answerQuestion(question.id, prompt ? null : false)
    function finish(e) {
        e.preventDefault()
        if (prompt && !value.trim()) return
        answerQuestion(question.id, prompt ? value.trim() : true)
    }
    useLayoutEffect(() => {
        const target = ref.current
        const previous = document.activeElement
        if (typeof target.showModal === "function") target.showModal()
        else target.setAttribute("open", "")
        if (prompt) { inputRef.current?.focus(); inputRef.current?.select() }
        else cancelRef.current?.focus()
        return () => {
            if (target.open && typeof target.close === "function") target.close()
            else target.removeAttribute("open")
            if (previous?.isConnected) previous.focus({preventScroll: true})
        }
    }, [prompt])
    return <dialog className="cs-confirm" ref={ref} aria-labelledby="cs-confirm-title" aria-describedby="cs-confirm-message"
        onCancel={e => { e.preventDefault(); cancel() }}
        onKeyDown={e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancel() } }}
        onClose={() => { if (ref.current?.isConnected && !ref.current.open) cancel() }}
        onClick={e => { if (e.target === ref.current) cancel() }}>
        <form onSubmit={finish} className="cs-confirm-form">
            <div className={"cs-confirm-icon " + (question.danger ? "cs-confirm-danger" : "")}>{question.danger ? <AlertTriangle size={22}/> : <Info size={22}/>}</div>
            <h2 id="cs-confirm-title">{question.title || (prompt ? "Rename" : "Confirm action")}</h2>
            <p id="cs-confirm-message">{question.message}</p>
            {prompt && <input ref={inputRef} aria-label={question.label || "New name"} required value={value} maxLength={question.maxLength ?? 120} onChange={e => setValue(e.target.value)} />}
            <div className="cs-confirm-actions">
                <button ref={cancelRef} type="button" className="cs-confirm-cancel" onClick={cancel}>Cancel</button>
                <button type="submit" className={"cs-confirm-submit " + (question.danger ? "cs-confirm-submit-danger" : "")} disabled={prompt && !value.trim()}>
                    {question.confirmLabel || (prompt ? "Save" : "Confirm")}
                </button>
            </div>
        </form>
    </dialog>
}

// Native dialogs occupy the browser's top layer; portal into the active dialog if necessary.
function useToastTarget() {
    const [target, setTarget] = useState(null)
    useLayoutEffect(() => {
        const update = () => {
            const dialogs = [...document.querySelectorAll("dialog[open]")]
            setTarget(dialogs.at(-1) || document.body)
        }
        update()
        if (typeof MutationObserver === "undefined") return
        const observer = new MutationObserver(update)
        observer.observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: ["open"]})
        return () => observer.disconnect()
    }, [])
    return target
}

export default function FeedbackHost() {
    const items = useSyncExternalStore(subscribe, getToasts, () => EMPTY)
    const question = useSyncExternalStore(subscribe, getQuestion, () => null)
    const target = useToastTarget()
    return <>
        {target && items.length > 0 && createPortal(
            <div className="cs-toast-stack" role="group" aria-label="Notifications">
                {items.map(item => <ToastCard key={item.id} item={item}/>)}
            </div>, target)}
        {question && createPortal(<Dialog key={question.id} question={question}/>, document.body)}
    </>
}
