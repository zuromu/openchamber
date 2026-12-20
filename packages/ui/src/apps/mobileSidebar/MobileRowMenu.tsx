import React from 'react';
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu';
import { useMobileRowMenuStore } from './mobileRowMenuState';

export const MobileRowMenu: React.FC<{
  disabled?: boolean;
  menu: React.ReactNode;
  children: React.ReactNode;
}> = ({ disabled = false, menu, children }) => {
  const menuKey = React.useId();
  const openKey = useMobileRowMenuStore((state) => state.openKey);
  const openMenu = useMobileRowMenuStore((state) => state.open);
  const closeMenu = useMobileRowMenuStore((state) => state.close);
  const openedByPress = React.useRef(false);
  const open = !disabled && openKey === menuKey;
  return (
    <ContextMenu
      disabled={disabled}
      open={open}
      onOpenChange={(nextOpen, details) => {
        openedByPress.current = nextOpen && details.event.type.startsWith('touch');
        if (nextOpen) openMenu(menuKey);
        else closeMenu(menuKey);
      }}
    >
      <ContextMenuTrigger
        render={<div />}
        onTouchStart={() => { openedByPress.current = false; }}
        onClickCapture={(event) => {
          if (!openedByPress.current) return;
          openedByPress.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent>{menu}</ContextMenuContent>
    </ContextMenu>
  );
};
