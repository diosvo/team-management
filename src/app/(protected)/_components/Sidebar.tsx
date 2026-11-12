import {
  memo,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Box,
  Button,
  Flex,
  HStack,
  Icon,
  IconButton,
  Separator,
  Span,
  Spinner,
  Text,
  VStack,
} from '@chakra-ui/react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  type LucideIcon,
} from 'lucide-react';

import { Tooltip } from '@/components/ui/tooltip';
import usePermissions from '@/hooks/use-permissions';

import {
  activeNavPath,
  BUTTON_CONFIG,
  FADE_CSS,
  flattenItems,
  isFolder,
  itemPath,
  itemSegment,
  NAV_INSET,
  navLabel,
  SCROLL_AREA_CSS,
  SIDEBAR_GROUP,
  type SidebarFolder,
  type SidebarItem,
  TOGGLE_CSS,
} from '../_helpers/utils';

function LoadingIndicator() {
  const { pending } = useLinkStatus();
  if (!pending) return null;

  return (
    <Spinner
      size="xs"
      colorPalette="gray"
      marginLeft="auto"
      marginInlineEnd={2}
      borderWidth={1}
    />
  );
}

/** Points down while folded, up once the sub-pages show. */
function Chevron({ isOpen }: { isOpen?: boolean }) {
  return (
    <Icon
      as={ChevronDown}
      boxSize={3.5}
      color="gray.500"
      transition="transform 0.2s"
      transform={isOpen ? 'rotate(180deg)' : undefined}
      _motionReduce={{ transition: 'none' }}
    />
  );
}

type NavButtonProps = {
  /** Without one the row is a plain button that folds sub-pages (see `onToggle`) */
  href?: string;
  label: string;
  icon: LucideIcon;
  /** The current page; also lights the button */
  isActive: boolean;
  /** Lit without being the current page: a folded-away sub-page is open */
  isHighlighted?: boolean;
  isExpanded: boolean;
  isDisabled?: boolean;
  /** Folder rows: whether the sub-pages are shown, and the list they control */
  isOpen?: boolean;
  controls?: string;
  onToggle?: () => void;
};

// Memoized: a route change re-renders only the old and new active buttons.
const NavButton = memo(function NavButton({
  href,
  label,
  icon,
  isActive,
  isHighlighted = isActive,
  isExpanded,
  isDisabled = false,
  isOpen,
  controls,
  onToggle,
}: NavButtonProps) {
  const content = (
    <>
      {/* Icon container with centered icon and flexible collapse behavior */}
      <Span
        display="flex"
        justifyContent="center"
        paddingInline={NAV_INSET}
        minWidth={0}
      >
        <Icon
          as={icon}
          size="sm"
          transition="color 0.2s"
          color={isDisabled ? undefined : isHighlighted ? 'black' : 'gray.600'}
        />
      </Span>
      {/* Zero-basis so it collapses to nothing without stealing icon width. */}
      <Span
        display="flex"
        alignItems="center"
        flex="1 1 0"
        minWidth={0}
        overflow="hidden"
        opacity={isExpanded ? 1 : 0}
        aria-hidden={!isExpanded}
        css={FADE_CSS}
      >
        <Span
          flex={1}
          minWidth={0}
          paddingInlineEnd={href ? 4 : 2}
          textAlign="start"
          truncate
        >
          {label}
        </Span>
        {href ? (
          !isDisabled && <LoadingIndicator />
        ) : (
          <Span display="flex" justifyContent="center" width={6} flexShrink={0}>
            <Chevron isOpen={isOpen} />
          </Span>
        )}
      </Span>
    </>
  );

  return (
    <Tooltip
      showArrow
      content={label}
      disabled={isExpanded || isDisabled}
      positioning={{ placement: 'right' }}
    >
      <Button
        {...BUTTON_CONFIG}
        variant={isHighlighted ? 'surface' : 'ghost'}
        fontWeight={isHighlighted ? 500 : 400}
        color={isHighlighted ? 'black' : 'gray.600'}
        // Spacing lives on the slots so the icon can centre itself when collapsed.
        gap={0}
        paddingInline={0}
        overflow="hidden"
        // Fills the row, up to the sub-page toggle when there is one.
        width="full"
        disabled={isDisabled}
        aria-label={label}
        asChild={!isDisabled && !!href}
        {...(!href && {
          'aria-expanded': isOpen,
          'aria-controls': controls,
          onClick: onToggle,
        })}
      >
        {isDisabled || !href ? (
          content
        ) : (
          <Link href={href} aria-current={isActive ? 'page' : undefined}>
            {content}
          </Link>
        )}
      </Button>
    </Tooltip>
  );
});

type SubNavButtonProps = {
  href: string;
  label: string;
  isActive: boolean;
};

/** A sub-page row: label only, hung off the parent's guide line. */
const SubNavButton = memo(function SubNavButton({
  href,
  label,
  isActive,
}: SubNavButtonProps) {
  return (
    <Button
      {...BUTTON_CONFIG}
      size="sm"
      justifyContent="flex-start"
      paddingInline={3}
      variant={isActive ? 'surface' : 'ghost'}
      fontWeight={isActive ? 500 : 400}
      color={isActive ? 'black' : 'gray.600'}
      asChild
    >
      <Link href={href} aria-current={isActive ? 'page' : undefined}>
        <Span flex={1} minWidth={0} textAlign="start" truncate>
          {label}
        </Span>
        <LoadingIndicator />
      </Link>
    </Button>
  );
});

type NavSectionProps = {
  item: SidebarItem | SidebarFolder;
  activePath?: string;
  isExpanded: boolean;
};

/**
 * A nav item and its sub-pages, Grafana-style. A page's row links to it and a
 * chevron beside it folds the sub-pages open; a folder's whole row is the
 * toggle. The section opens by itself on one of its sub-pages. On the
 * collapsed rail the sub-pages are hidden, the item stays lit for them, and a
 * folder links to its first sub-page.
 */
function NavSection({ item, activePath, isExpanded }: NavSectionProps) {
  const t = useTranslations('shell.sidebar');
  const tNav = useTranslations('shell.nav');
  const [toggled, setToggled] = useState<boolean>();

  const folder = isFolder(item);
  const children = item.children ?? [];
  const href = itemPath(folder ? children[0]! : item);
  const key = folder ? item.label : itemSegment(item);
  const label = navLabel(tNav, key);
  const listId = `nav-${key}`;

  const isCurrent = !folder && href === activePath;
  const isChildActive = children.some(
    (child) => itemPath(child) === activePath,
  );
  const isOpen = toggled ?? isChildActive;
  const showChildren = isExpanded && isOpen && children.length > 0;
  const isHighlighted = isCurrent || (isChildActive && !showChildren);
  const toggle = () => setToggled(!isOpen);

  return (
    <>
      {folder && isExpanded ? (
        <NavButton
          icon={item.icon}
          label={label}
          isActive={false}
          isHighlighted={isHighlighted}
          isExpanded
          isOpen={isOpen}
          controls={listId}
          onToggle={toggle}
        />
      ) : (
        <HStack gap={1}>
          <Box flex={1} minWidth={0}>
            <NavButton
              icon={item.icon}
              href={href}
              label={label}
              isActive={isCurrent}
              isHighlighted={isHighlighted}
              isExpanded={isExpanded}
              isDisabled={!folder && item.disabled}
            />
          </Box>
          {isExpanded && children.length > 0 && (
            <IconButton
              size="2xs"
              variant="ghost"
              aria-label={t('subpages', { label })}
              aria-expanded={isOpen}
              aria-controls={listId}
              onClick={toggle}
            >
              <Chevron isOpen={isOpen} />
            </IconButton>
          )}
        </HStack>
      )}
      {showChildren && (
        <VStack
          id={listId}
          alignItems="stretch"
          gap={1}
          // Guide line under the parent icon; labels line up with its label.
          marginInlineStart={6}
          paddingInlineStart={3}
          borderInlineStartWidth={1}
          borderColor="gray.200"
        >
          {children.map((child) => {
            const childHref = itemPath(child);
            return (
              <SubNavButton
                key={childHref}
                href={childHref}
                label={navLabel(tNav, itemSegment(child))}
                isActive={childHref === activePath}
              />
            );
          })}
        </VStack>
      )}
    </>
  );
}

type SidebarToggleProps = {
  isExpanded: boolean;
  onToggle: () => void;
};

/** Compose inside `<Sidebar>` on the desktop rail. */
export function SidebarToggle({ isExpanded, onToggle }: SidebarToggleProps) {
  const t = useTranslations('shell.sidebar');
  const label = isExpanded ? t('collapseMenu') : t('expandMenu');

  return (
    <Tooltip showArrow content={label} positioning={{ placement: 'right' }}>
      <IconButton
        size="2xs"
        position="absolute"
        // Centred on the first nav row, Dashboard (root padding + half a row,
        // whose height follows BUTTON_CONFIG's size).
        top={{ base: 5, mdTo2xl: 6 }}
        right={0}
        zIndex={1}
        transform="translateX(50%)"
        variant="outline"
        backgroundColor="white"
        _hover={{ backgroundColor: 'gray.50' }}
        css={TOGGLE_CSS}
        aria-label={label}
        onClick={onToggle}
      >
        <Icon as={isExpanded ? ChevronLeft : ChevronRight} />
      </IconButton>
    </Tooltip>
  );
}

type SidebarProps = {
  isExpanded: boolean;
  /** Slot for `<SidebarToggle />`; the mobile drawer leaves it empty. */
  children?: ReactNode;
};

export default function Sidebar({ isExpanded, children }: SidebarProps) {
  const pathname = usePathname();
  const { can } = usePermissions();
  const t = useTranslations('shell.sidebar');

  const visibleGroups = useMemo(
    () =>
      SIDEBAR_GROUP.flatMap((group) => {
        const allowed = ({ resource, action = 'view' }: SidebarItem) =>
          can(resource, action);
        const visible = group.items.flatMap<SidebarItem | SidebarFolder>(
          (item) => {
            const children = item.children?.filter(allowed);
            if (isFolder(item)) {
              return children?.length ? [{ ...item, children }] : [];
            }
            return allowed(item) ? [{ ...item, children }] : [];
          },
        );
        return visible.length ? [{ ...group, items: visible }] : [];
      }),
    [can],
  );

  // Sub-pages (a player's progression, Add Result) keep their item lit.
  const activePath = useMemo(
    () =>
      activeNavPath(
        pathname,
        visibleGroups.flatMap(({ items }) => flattenItems(items).map(itemPath)),
      ),
    [pathname, visibleGroups],
  );

  // `data-scrolling` on the root fades the toggle out while scrolling.
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollTimeout = useRef<ReturnType<typeof setTimeout>>(undefined);

  const handleScroll = () => {
    rootRef.current?.setAttribute('data-scrolling', '');
    clearTimeout(scrollTimeout.current);
    scrollTimeout.current = setTimeout(
      () => rootRef.current?.removeAttribute('data-scrolling'),
      800,
    );
  };

  useEffect(() => () => clearTimeout(scrollTimeout.current), []);

  return (
    <VStack
      ref={rootRef}
      position="relative"
      height="full"
      alignItems="stretch"
      paddingBlock={4}
    >
      {children}

      {/* Explicit inset: scrollbar gutters are 0px with overlay scrollbars. */}
      <VStack
        as="nav"
        aria-label={t('mainNav')}
        flex={1}
        minHeight={0}
        overflowY="auto"
        alignItems="stretch"
        gap={4}
        paddingInline={2}
        css={SCROLL_AREA_CSS}
        onScroll={handleScroll}
      >
        {visibleGroups.map(({ title, hideTitle, items }) => (
          <VStack key={title} alignItems="stretch">
            {/* Fixed height; title and separator cross-fade in place. */}
            {!hideTitle && (
              <Flex position="relative" height={4} alignItems="center">
                <Text
                  textStyle="overline"
                  color="gray.700"
                  marginLeft={NAV_INSET}
                  truncate
                  opacity={isExpanded ? 1 : 0}
                  aria-hidden={!isExpanded}
                  css={FADE_CSS}
                >
                  {t(`groups.${title}`)}
                </Text>
                <Separator
                  position="absolute"
                  insetInline={0}
                  opacity={isExpanded ? 0 : 1}
                  aria-hidden={isExpanded}
                  css={FADE_CSS}
                />
              </Flex>
            )}
            {items.map((item) => (
              <NavSection
                key={isFolder(item) ? item.label : itemPath(item)}
                item={item}
                activePath={activePath}
                isExpanded={isExpanded}
              />
            ))}
          </VStack>
        ))}
      </VStack>
    </VStack>
  );
}
