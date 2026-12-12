import { useState } from "react";
import {
  X,
  Settings2,
  Plug,
  CreditCard,
  Globe2,
  Moon,
  Sun,
  Check,
  ExternalLink,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

type SettingsPanelProps = {
  open: boolean;
  onClose: () => void;
  theme: "light" | "dark";
  onThemeChange: (theme: "light" | "dark") => void;
};

const CONNECTORS = [
  { name: "Google Drive", detail: "Fayllar bilan ishlash", icon: "G" },
  { name: "Gmail", detail: "Elektron xatlar", icon: "M" },
  { name: "Google Calendar", detail: "Taqvim va rejalar", icon: "C" },
  { name: "GitHub", detail: "Kod va repozitoriylar", icon: "GH" },
  { name: "Notion", detail: "Sahifalar va qaydlar", icon: "N" },
  { name: "Dropbox", detail: "Bulutli fayllar", icon: "D" },
];

const PLANS = [
  {
    name: "Free",
    price: "$0",
    period: "doim bepul",
    description: "Boshlash va kundalik foydalanish uchun.",
    features: ["Asosiy AI suhbatlari", "Suhbatlar tarixi", "Asosiy sozlamalar"],
    current: true,
  },
  {
    name: "Plus",
    price: "$9.99",
    period: "oyiga",
    description: "Ko‘proq imkoniyat va kengaytirilgan limitlar.",
    features: ["Kengaytirilgan AI imkoniyatlari", "Yuqoriroq foydalanish limiti", "Ustuvor ishlash"],
    current: false,
  },
  {
    name: "Team",
    price: "$19.99",
    period: "foydalanuvchi / oy",
    description: "Jamoaviy ish uchun mo‘ljallangan tarif.",
    features: ["Jamoa uchun ish maydoni", "Umumiy boshqaruv", "Jamoaviy sozlamalar"],
    current: false,
  },
];

export function SettingsPanel({
  open,
  onClose,
  theme,
  onThemeChange,
}: SettingsPanelProps) {
  const [section, setSection] = useState<"general" | "connectors" | "plans">("general");
  const [language, setLanguage] = useState("O‘zbekcha");
  const [responseStyle, setResponseStyle] = useState("Muvozanatli");
  const [webSearch, setWebSearch] = useState(true);
  const [connected, setConnected] = useState<string[]>([]);

  if (!open) return null;

  function toggleConnector(name: string) {
    setConnected((current) =>
      current.includes(name)
        ? current.filter((item) => item !== name)
        : [...current, name],
    );
  }

  return (
    <div className="bruz-settings-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="bruz-settings"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bruz-settings-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="bruz-settings-header">
          <div>
            <span className="bruz-settings-eyebrow">BRUZ AI</span>
            <h2 id="bruz-settings-title">Sozlamalar</h2>
          </div>
          <button className="bruz-settings-close" type="button" onClick={onClose} aria-label="Yopish">
            <X size={20} />
          </button>
        </header>

        <nav className="bruz-settings-tabs" aria-label="Sozlamalar bo‘limlari">
          <button type="button" data-active={section === "general"} onClick={() => setSection("general")}>
            <Settings2 size={16} /> Umumiy
          </button>
          <button type="button" data-active={section === "connectors"} onClick={() => setSection("connectors")}>
            <Plug size={16} /> Connectors
          </button>
          <button type="button" data-active={section === "plans"} onClick={() => setSection("plans")}>
            <CreditCard size={16} /> Tariflar
          </button>
        </nav>

        <div className="bruz-settings-content">
          {section === "general" && (
            <div className="bruz-settings-section">
              <div className="bruz-settings-section-title">
                <Globe2 size={18} />
                <div><strong>Til va javob</strong><span>BRUZ AI qanday ishlashini sozlang.</span></div>
              </div>
              <label className="bruz-setting-row">
                <span>Ilova tili</span>
                <select value={language} onChange={(event) => setLanguage(event.target.value)}>
                  <option>O‘zbekcha</option>
                  <option>English</option>
                  <option>Русский</option>
                  <option>한국어</option>
                </select>
              </label>
              <label className="bruz-setting-row">
                <span>Javob uslubi</span>
                <select value={responseStyle} onChange={(event) => setResponseStyle(event.target.value)}>
                  <option>Muvozanatli</option>
                  <option>Qisqa</option>
                  <option>Batafsil</option>
                  <option>Professional</option>
                </select>
              </label>
              <div className="bruz-setting-row">
                <span>Mavzu</span>
                <div className="bruz-theme-switch">
                  <button type="button" data-active={theme === "light"} onClick={() => onThemeChange("light")}>
                    <Sun size={15} /> Yorug‘
                  </button>
                  <button type="button" data-active={theme === "dark"} onClick={() => onThemeChange("dark")}>
                    <Moon size={15} /> Qorong‘i
                  </button>
                </div>
              </div>
              <label className="bruz-setting-row">
                <span><strong>Web qidiruv</strong><small>Internetdan ma’lumot izlashga ruxsat.</small></span>
                <input type="checkbox" checked={webSearch} onChange={(event) => setWebSearch(event.target.checked)} />
              </label>
              <div className="bruz-settings-note"><ShieldCheck size={17} /> Sozlamalar hozircha ushbu qurilmadagi oynada amal qiladi.</div>
            </div>
          )}

          {section === "connectors" && (
            <div className="bruz-settings-section">
              <div className="bruz-settings-section-title">
                <Plug size={18} />
                <div><strong>Ilovalarni ulash</strong><span>Tashqi xizmatlar bilan integratsiyalar.</span></div>
              </div>
              <div className="bruz-connectors-list">
                {CONNECTORS.map((connector) => {
                  const isConnected = connected.includes(connector.name);
                  return (
                    <div className="bruz-connector" key={connector.name}>
                      <div className="bruz-connector-icon">{connector.icon}</div>
                      <div className="bruz-connector-copy"><strong>{connector.name}</strong><span>{connector.detail}</span></div>
                      <button type="button" data-connected={isConnected} onClick={() => toggleConnector(connector.name)}>
                        {isConnected ? <><Check size={14} /> Tanlandi</> : "Ulash"}
                      </button>
                    </div>
                  );
                })}
              </div>
              <p className="bruz-settings-note"><ExternalLink size={16} /> Bu hozircha demo interfeys. Haqiqiy ulanish uchun OAuth va xizmat API ruxsatlari kerak.</p>
            </div>
          )}

          {section === "plans" && (
            <div className="bruz-settings-section">
              <div className="bruz-settings-section-title">
                <Sparkles size={18} />
                <div><strong>BRUZ AI tariflari</strong><span>Rejangizga mos imkoniyatlarni tanlang.</span></div>
              </div>
              <div className="bruz-plans">
                {PLANS.map((plan) => (
                  <article className="bruz-plan" data-current={plan.current} key={plan.name}>
                    <div className="bruz-plan-top"><strong>{plan.name}</strong>{plan.current && <span>Joriy tarif</span>}</div>
                    <div className="bruz-plan-price">{plan.price}<small> / {plan.period}</small></div>
                    <p>{plan.description}</p>
                    <ul>{plan.features.map((feature) => <li key={feature}><Check size={14} /> {feature}</li>)}</ul>
                    <button type="button" disabled={!plan.current}>
                      {plan.current ? "Faol tarif" : "Tez orada"}
                    </button>
                  </article>
                ))}
              </div>
              <p className="bruz-settings-note"><CreditCard size={16} /> Pullik tariflar hozircha namuna. To‘lov tizimi ulanmagan.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
