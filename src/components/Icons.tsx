import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

export function BrintellMark(props: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" aria-hidden="true" {...props}>
      <rect x="2" y="2" width="24" height="24" rx="6" stroke="currentColor" strokeWidth="1.75" />
      <path d="M9.5 19V9H14.5C16.2 9 17.5 10 17.5 11.6C17.5 12.7 16.8 13.5 15.8 13.8C17.1 14.1 18 15 18 16.4C18 18 16.6 19 14.7 19H9.5Z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
      <path d="M9.5 13.9H14.2" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      <circle cx="20.5" cy="7.5" r="1.5" fill="#2E6BFF" />
    </svg>
  );
}

export function VolumeOnIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <path d="M3.5 7.5H6.8L11 4V16L6.8 12.5H3.5V7.5Z" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" />
      <path d="M13.8 7.2C14.7 8 15.2 9 15.2 10C15.2 11 14.7 12 13.8 12.8" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
      <path d="M15.9 5.2C17.2 6.4 17.9 8.1 17.9 10C17.9 11.9 17.2 13.6 15.9 14.8" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
    </svg>
  );
}

export function VolumeOffIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <path d="M3.5 7.5H6.8L11 4V16L6.8 12.5H3.5V7.5Z" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" />
      <path d="M14 7.5L17.5 12.5M17.5 7.5L14 12.5" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
    </svg>
  );
}

export function QrCodeIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <rect x="3" y="3" width="5.5" height="5.5" rx="1" stroke="currentColor" strokeWidth="1.65" />
      <rect x="11.5" y="3" width="5.5" height="5.5" rx="1" stroke="currentColor" strokeWidth="1.65" />
      <rect x="3" y="11.5" width="5.5" height="5.5" rx="1" stroke="currentColor" strokeWidth="1.65" />
      <path d="M11.5 11.5H14V14H11.5V11.5ZM15.5 14H17V17H14V15.5M11.5 16.5H12.5" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <rect x="7" y="7" width="9.5" height="9.5" rx="2" stroke="currentColor" strokeWidth="1.65" />
      <path d="M13 7V5.5C13 4.4 12.1 3.5 11 3.5H5.5C4.4 3.5 3.5 4.4 3.5 5.5V11C3.5 12.1 4.4 13 5.5 13H7" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
    </svg>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <path d="M4.5 10.5L8.2 14.2L15.8 6.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <path d="M16 10A6 6 0 1 1 14.2 5.7L16.5 8" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16.5 4.2V8H12.7" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function LogOutIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <path d="M8 16.5H5.5C4.4 16.5 3.5 15.6 3.5 14.5V5.5C3.5 4.4 4.4 3.5 5.5 3.5H8" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" />
      <path d="M12.5 13.5L16.2 10L12.5 6.5M16 10H8" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function AwardIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <circle cx="12" cy="9.5" r="5.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8.5 14.2L7 21L12 18.5L17 21L15.5 14.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <path d="M5.5 5.5L14.5 14.5M14.5 5.5L5.5 14.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}
