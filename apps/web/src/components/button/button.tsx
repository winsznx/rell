import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import styles from "./button.module.css";

export type ButtonVariant = "primary" | "secondary" | "danger";
export type ButtonSize = "regular" | "compact";

interface StyleProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
}

function classNames(variant: ButtonVariant = "primary", size: ButtonSize = "regular", block = false): string {
  return [styles.button, styles[variant], styles[size], block ? styles.block : ""].filter(Boolean).join(" ");
}

type ButtonProps = StyleProps & ButtonHTMLAttributes<HTMLButtonElement>;

export function Button({ variant, size, block, type = "button", className, ...rest }: ButtonProps): ReactNode {
  const base = classNames(variant, size, block);
  return <button type={type} className={className ? `${base} ${className}` : base} {...rest} />;
}

interface ButtonLinkProps extends StyleProps {
  href: string;
  children: ReactNode;
  external?: boolean;
}

export function ButtonLink({ href, children, external = false, variant, size, block }: ButtonLinkProps): ReactNode {
  const className = classNames(variant, size, block);
  if (external) {
    return (
      <a className={className} href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  }
  return (
    <Link className={className} href={href}>
      {children}
    </Link>
  );
}
