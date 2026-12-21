import { live, mediaPath } from "./service";
import React, { useState, useRef, useEffect } from "react";
import {
  X,
  ArrowUpRight,
  Plus,
  ChevronDown,
  ChevronRight,
  Search,
  Check,
  SquarePen,
  Trash2,
  BookOpen,
} from "lucide-react";
export const fmt = (n) =>
  n == null ? "—" : n.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
export const short = (n) =>
  n == null
    ? "—"
    : Math.abs(n) >= 1e8
      ? fmt(n / 1e8) + "亿"
      : Math.abs(n) >= 1e4
        ? fmt(n / 1e4) + "万"
        : fmt(n);
export const pct = (n) => (n == null ? "—" : fmt(n * 100) + "%");
export const colors = [
  "#6b56ee",
  "#2db7a5",
  "#5699f6",
  "#ffad53",
  "#ef79a6",
  "#9277ae",
  "#a4afc1",
];
export const BG = [
  "#eeeaff",
  "#dcf8f2",
  "#e4f0ff",
  "#fff2dd",
  "#ffebf3",
  "#f5ecff",
  "#edf0f5",
];
export function Tag({ i = 0, children }) {
  return (
    <span
      className="tag"
      style={{
        background: BG[i],
        color: [
          "#6551da",
          "#118979",
          "#3274cc",
          "#b86a15",
          "#c44378",
          "#8d59af",
          "#69758a",
        ][i],
      }}
    >
      {children}
    </span>
  );
}
export function Btn({ icon: I, children, className = "", ...props }) {
  return (
    <button type="button" className={"btn " + className} {...props}>
      {I && <I size={16} />}
      {children}
    </button>
  );
}
export function Select({ options, value, onChange, label = "筛选", ...rest }) {
  return (
    <span className="select">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
      >
        {options.map((o) => {
          const [v, l] = Array.isArray(o) ? o : [o, o];
          return (
            <option key={v} value={v}>
              {l}
            </option>
          );
        })}
      </select>
      <ChevronDown size={14} />
    </span>
  );
}
export function Avatar({ a }) {
  const [failed, F] = useState("");
  const src = mediaPath(a.handle, "avatar") + "?v=" + (a.profile?.stamp || "");
  if (
    live &&
    (a.profile || a.scans?.length) &&
    a.platform.toLowerCase() === "tiktok" &&
    failed !== src
  )
    return (
      <img
        src={src}
        alt={a.name + " 的头像"}
        className="avatar"
        loading="lazy"
        onError={() => F(src)}
      />
    );
  let i = [...a.name].reduce((s, v) => s + v.charCodeAt(0), 0) % 7;
  if (a.id.startsWith("demo")) i = Number(a.id[4]) % 7;
  return (
    <span
      className="avatar"
      style={{
        background: [
          "linear-gradient(140deg,#233427,#779478)",
          "linear-gradient(135deg,#e195a3,#a23e70)",
          "linear-gradient(140deg,#ea8723,#ffd496)",
          "linear-gradient(145deg,#213149,#467fb7)",
          "linear-gradient(120deg,#6731a5,#b9a6e6)",
          "linear-gradient(145deg,#889b8d,#30443c)",
          "linear-gradient(140deg,#262a36,#606672)",
        ][i],
      }}
    >
      {a.name.slice(0, 1).toUpperCase()}
    </span>
  );
}
export function Who({ a, onClick }) {
  return (
    <button className="who" onClick={onClick} disabled={!onClick}>
      <Avatar a={a} />
      <div>
        <strong>{a.name}</strong>
        <small>@{a.handle}</small>
      </div>
    </button>
  );
}
export const External = ({ url, children }) =>
  url ? (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {children}
      <ArrowUpRight size={14} />
    </a>
  ) : (
    children
  );
export function Panel({ title, right, children, className = "" }) {
  return (
    <section className={"panel " + className}>
      {title && (
        <div className="row spread head">
          <h3>{title}</h3>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}
export function Empty({ children = "暂无记录" }) {
  return (
    <div className="empty">
      <BookOpen size={24} />
      {children}
    </div>
  );
}
export function SearchBox({ value, onChange, placeholder }) {
  return (
    <label className="search">
      <Search size={16} />
      <input
        type="search"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
export function Modal({ title, close, children }) {
  const r = useRef();
  useEffect(() => {
    let el = r.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={r} onCancel={close}>
      <div className="spread head sticky">
        <h3>{title}</h3>
        <Btn aria-label="关闭" className="ghost" icon={X} onClick={close} />
      </div>
      <div className="dialogContent">{children}</div>
    </dialog>
  );
}
export function Field({ label, wide, as, options, help, ...props }) {
  return (
    <label className={"field " + (wide ? "wide" : "")}>
      <span>
        {label}
        {props.required ? " *" : ""}
      </span>
      {options ? (
        <select {...props}>
          {options.map((o) => {
            let [v, l] = Array.isArray(o) ? o : [o, o];
            return (
              <option key={v} value={v}>
                {l}
              </option>
            );
          })}
        </select>
      ) : as === "text" ? (
        <textarea rows="3" {...props} />
      ) : (
        <input {...props} />
      )}
      {help && <small>{help}</small>}
    </label>
  );
}
export function Edit({ value, fields, save, remove, after, info }) {
  const [v, set] = useState(value);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(v);
      }}
    >
      {info && <p className="hint">{info}</p>}
      <div className="grid form">
        {fields.map((x) => {
          if (typeof x === "string")
            return (
              <h4 key={x} className="wide">
                {x}
              </h4>
            );
          const [k, label, type, required, placeholder] = x;
          let num = type === "number" || type === "count";
          return (
            <Field
              key={k}
              label={label}
              wide={["text", "wide", "url"].includes(type)}
              as={type}
              type={
                num
                  ? "number"
                  : type === "text" || type === "wide" || Array.isArray(type)
                    ? "text"
                    : type || "text"
              }
              step={type === "count" ? 1 : "any"}
              min={num ? 0 : undefined}
              options={Array.isArray(type) ? type : undefined}
              required={required}
              placeholder={placeholder}
              value={v[k] ?? ""}
              onChange={(e) =>
                set({
                  ...v,
                  [k]: num
                    ? e.target.value === ""
                      ? null
                      : Number(e.target.value)
                    : e.target.value,
                })
              }
            />
          );
        })}
      </div>
      {after?.(v, set)}
      <div className="actions">
        {remove && (
          <Btn className="danger" icon={Trash2} onClick={remove}>
            删除
          </Btn>
        )}
        <button className="btn primary">
          <Check size={16} />
          保存
        </button>
      </div>
    </form>
  );
}
export const Add = ({ children, ...p }) => (
  <Btn className="primary" icon={Plus} {...p}>
    {children}
  </Btn>
);
export const Pen = ({ onClick }) => (
  <Btn className="ghost" title="编辑" icon={SquarePen} onClick={onClick} />
);
export const Next = ({ children, onClick }) => (
  <button className="link" onClick={onClick}>
    {children}
    <ChevronRight size={15} />
  </button>
);
