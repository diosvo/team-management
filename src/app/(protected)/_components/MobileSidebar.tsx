'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  CloseButton,
  Drawer,
  IconButton,
  Portal,
  useBreakpointValue,
} from '@chakra-ui/react';
import { Menu } from 'lucide-react';

import { useSessionContext } from '@/providers/session';

import Sidebar from './Sidebar';

export default function MobileSidebar() {
  const t = useTranslations('shell.header');
  const { isAuthenticated } = useSessionContext();
  const [open, setOpen] = useState<boolean>(false);

  const pathname = usePathname();
  const isDesktop = useBreakpointValue({ base: false, lg: true });

  // Past `lg`, the persistent sidebar takes over.
  useEffect(() => {
    if (isDesktop) setOpen(false);
  }, [isDesktop]);

  // Protected layout persists; close drawer on route change.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  if (!isAuthenticated) return null;

  return (
    <Drawer.Root
      placement="start"
      open={open}
      onOpenChange={(event) => setOpen(event.open)}
    >
      <Drawer.Trigger asChild>
        <IconButton
          hideFrom="lg"
          size="sm"
          variant="ghost"
          aria-label={t('openNavigation')}
        >
          <Menu />
        </IconButton>
      </Drawer.Trigger>
      <Portal>
        <Drawer.Backdrop />
        <Drawer.Positioner>
          <Drawer.Content maxWidth="224px">
            <Drawer.Header justifyContent="flex-end" height={12} padding={1}>
              <Drawer.CloseTrigger asChild position="static">
                <CloseButton size="2xs" borderRadius="full" />
              </Drawer.CloseTrigger>
            </Drawer.Header>
            <Drawer.Body padding={0}>
              <Sidebar isExpanded />
            </Drawer.Body>
          </Drawer.Content>
        </Drawer.Positioner>
      </Portal>
    </Drawer.Root>
  );
}
