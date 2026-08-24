import { Mail, MapPin, Menu, Phone, X } from 'lucide-react';
import { useEffect, useState } from 'react';

type Props = {
  baseUrl: string;
  currentPath: string;
  phone: string;
  phoneHref: string;
  email: string;
  emailHref: string;
  region: string;
};

const navigation = [
  { label: 'Главная', path: '' },
  { label: 'Каталог', path: 'catalog/' },
  { label: 'О компании', path: 'about/' },
  { label: 'Контакты', path: 'contacts/' },
];

export default function HeaderNav(props: Props) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    document.body.classList.toggle('menu-open', isOpen);
    return () => document.body.classList.remove('menu-open');
  }, [isOpen]);

  const href = (path: string) => `${props.baseUrl}${path}`;
  const isActive = (path: string) => {
    const target = href(path);
    return path === '' ? props.currentPath === target : props.currentPath.startsWith(target);
  };

  return (
    <header className="site-header">
      <div className="header-utility">
        <div className="shell header-utility-inner">
          <span><MapPin size={15} aria-hidden="true" />{props.region}</span>
          <a href={props.emailHref}><Mail size={15} aria-hidden="true" />{props.email}</a>
        </div>
      </div>

      <div className="shell header-main">
        <a className="brand" href={href('')} aria-label="СПЕЦМЕТМАШ — главная">
          <span className="brand-mark" aria-hidden="true">СМ</span>
          <span className="brand-copy">
            <strong>СПЕЦМЕТМАШ</strong>
            <small>Трубы и металлопрокат</small>
          </span>
        </a>

        <nav className="desktop-nav" aria-label="Основная навигация">
          {navigation.map((item) => (
            <a className={isActive(item.path) ? 'active' : ''} href={href(item.path)} key={item.path}>
              {item.label}
            </a>
          ))}
        </nav>

        <a className="header-phone" href={props.phoneHref}>
          <Phone size={18} aria-hidden="true" />
          <span><small>Связаться с менеджером</small><strong>{props.phone}</strong></span>
        </a>

        <button
          className="menu-toggle"
          type="button"
          aria-label={isOpen ? 'Закрыть меню' : 'Открыть меню'}
          aria-expanded={isOpen}
          aria-controls="mobile-menu"
          onClick={() => setIsOpen((value) => !value)}
        >
          {isOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </div>

      <div className={`mobile-menu${isOpen ? ' open' : ''}`} id="mobile-menu">
        <nav className="shell" aria-label="Мобильная навигация">
          {navigation.map((item) => (
            <a
              className={isActive(item.path) ? 'active' : ''}
              href={href(item.path)}
              key={item.path}
              onClick={() => setIsOpen(false)}
            >
              {item.label}
            </a>
          ))}
          <a className="mobile-contact" href={props.phoneHref}>
            <Phone size={18} aria-hidden="true" />{props.phone}
          </a>
          <a className="mobile-contact" href={props.emailHref}>
            <Mail size={18} aria-hidden="true" />{props.email}
          </a>
        </nav>
      </div>
    </header>
  );
}
