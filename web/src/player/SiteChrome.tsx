import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import {
  House,
  Target,
  Users,
  Wallet,
  Trophy,
  User,
  Menu,
  Mail,
  ArrowUpRight,
  History,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { supportEmail } from "../../../mobile/lib/terms";
import "./player.css";

const pages = [
  ["/", "Home", House],
  ["/calls", "Calls", Target],
  ["/multiplayer", "Multiplayer", Users],
  ["/wallet", "Wallet", Wallet],
  ["/transactions", "Transactions", History],
  ["/leaderboard", "Leaderboard", Trophy],
  ["/account", "Account", User],
] as const;

export function SiteHeader({ title, children }: { title: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const current = title === "Call it before it happens" ? "Home" : title;
  return (
    <header className="site-header">
      <Link to="/" className="site-brand">
        <img src="/logo.png" alt="Callit" width={40} height={40} />
        <span aria-hidden>callit</span>
      </Link>
      {children && <div className="site-wallet">{children}</div>}
      <Sheet open={open} onOpenChange={setOpen}>
        <nav className="site-tabs" aria-label="Quick navigation">
          {pages.map(([to, label, Icon]) => (
            <Link key={to} to={to} activeOptions={{ exact: true }}>
              <Icon size={20} aria-hidden /> {label}
            </Link>
          ))}
          <SheetTrigger aria-label={`Open menu, current page ${current}`}>
            <Menu size={20} aria-hidden /> Menu
          </SheetTrigger>
        </nav>
        <SheetContent
          side="right"
          aria-describedby={undefined}
          className="overflow-y-auto border-[#29303a] bg-[#0c1016] text-white"
        >
          <SheetTitle className="text-white">Main menu</SheetTitle>
          <nav className="site-menu" aria-label="Main">
            {pages.map(([to, label, Icon]) => (
              <Link key={to} to={to} activeOptions={{ exact: true }} onClick={() => setOpen(false)}>
                <Icon size={20} aria-hidden /> {label}
              </Link>
            ))}
          </nav>
        </SheetContent>
      </Sheet>
    </header>
  );
}

export function SiteFooter({ staff }: { staff?: boolean }) {
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="footer-brand">
          <Link to="/">
            <img src="/logo.png" alt="Callit home" width={44} height={44} />
          </Link>
          <span>Call it before it happens.</span>
        </div>
        <a className="footer-support" href={"mailto:" + supportEmail}>
          <Mail size={19} aria-hidden />
          <span>
            <small>Contact support</small>
            {supportEmail}
          </span>
          <ArrowUpRight size={16} aria-hidden />
        </a>
      </div>
      <div className="footer-base">
        <span>© {new Date().getFullYear()} Callit</span>
        <nav className="footer-links" aria-label="Footer">
          <Link to="/terms">Terms</Link>
          <Link to="/privacy">Privacy policy</Link>
          {staff && <Link to="/admin">Staff tools</Link>}
        </nav>
        <span className="footer-age">
          <b>18+</b> Play responsibly
        </span>
      </div>
    </footer>
  );
}
