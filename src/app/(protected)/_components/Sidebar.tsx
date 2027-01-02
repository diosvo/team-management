import { memo, type ReactNode, useMemo, useState } from 'react';
import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Box,
  Button,
  type ButtonProps,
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
  BUTTON_CONFIG,
  closestPath,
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
function Chevron({ isOpen }: { isOpen: boolean }) {
  return (
    <Icon
      as={ChevronDown}
      boxSize={3.5}
      transition="transform 0.2s"
      transform={isOpen ? 'rotate(180deg)' : undefined}
      _motionReduce={{ transition: 'none' }}
    />
  );
}

const highlightProps = (isHighlighted: boolean) =>
  isHighlighted
    ? ({ variant: 'surface', fontWeight: 500, color: 'black' } as const)
    : ({ variant: 'ghost', fontWeight: 400, color: 'gray.600' } as const);

type NavButtonProps = ({
  label: string;
  icon: LucideIcon;
  /** The page, or a folded-away sub-page, is open */
  isHighlighted: boolean;
  isExpanded: boolean;
} & Partial<{
  /** Without one the row is a plain button */
  href: string;
  /** The page itself is open */
  isCurrent: boolean;
  /** Replaces the loading indicator at the end of the row */
  trailing: ReactNode;
}>) &
  Pick<
    ButtonProps,
    | 'disabled'
    | 'onClick'
    | 'backgroundColor'
    | 'aria-expanded'
    | 'aria-controls'
  >;

// Memoized: a route change re-renders only the old and new active buttons.
const NavButton = memo(function NavButton({
  href,
  label,
  icon,
  isCurrent,
  isHighlighted,
  isExpanded,
  trailing,
  disabled,
  ...rest
}: NavButtonProps) {
  const { color, ...highlight } = highlightProps(isHighlighted);
  const isLink = !!href && !disabled;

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
          boxSize={{ base: 3.5, lg: 4 }}
          transition="color 0.2s"
          color={disabled ? undefined : color}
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
          paddingInlineEnd={trailing ? 2 : 4}
          textAlign="start"
          truncate
        >
          {label}
        </Span>
        {trailing ?? <LoadingIndicator />}
      </Span>
    </>
  );

  return (
    <Tooltip
      showArrow
      content={label}
      disabled={isExpanded || disabled}
      positioning={{ placement: 'right' }}
    >
      <Button
        {...BUTTON_CONFIG}
        {...highlight}
        color={color}
        // Spacing lives on the slots so the icon can centre itself when collapsed.
        gap={0}
        paddingInline={0}
        overflow="hidden"
        // Fills the row, up to the sub-page toggle when there is one.
        width="full"
        disabled={disabled}
        aria-label={label}
        asChild={isLink}
        {...rest}
      >
        {isLink ? (
          <Link href={href} aria-current={isCurrent ? 'page' : undefined}>
            {content}
          </Link>
        ) : (
          content
        )}
      </Button>
    </Tooltip>
  );
});

type SubNavButtonProps = {
  href: string;
  label: string;
  isCurrent: boolean;
};

/** A sub-page row: label only, hung off the parent's guide line. */
const SubNavButton = memo(function SubNavButton({
  href,
  label,
  isCurrent,
}: SubNavButtonProps) {
  return (
    <Button
      {...BUTTON_CONFIG}
      {...highlightProps(isCurrent)}
      size={{ base: 'xs', lg: 'sm' }}
      justifyContent="flex-start"
      paddingInline={3}
      asChild
    >
      <Link href={href} aria-current={isCurrent ? 'page' : undefined}>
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
 * - Page links to itself; chevron toggles sub-pages.
 * - Folder's row toggles sub-pages or links to the first one.
 * - Folders start open; pages open while on a sub-page.
 * - The user's own toggle wins over both.
 * - Stays highlighted on collapsed rail.
 */
function NavSection({ item, activePath, isExpanded }: NavSectionProps) {
  const t = useTranslations('shell.sidebar');
  const tNav = useTranslations('shell.nav');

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
  const [toggled, setToggled] = useState<boolean>();
  const isOpen = toggled ?? (folder || isChildActive);
  const showChildren = isExpanded && isOpen && children.length > 0;
  const isHighlighted = isCurrent || (isChildActive && !showChildren);
  const disclosure = {
    'aria-expanded': isOpen,
    'aria-controls': listId,
    onClick: () => setToggled(!isOpen),
  };

  return (
    <>
      {folder && isExpanded ? (
        <NavButton
          icon={item.icon}
          label={label}
          isHighlighted={isHighlighted}
          isExpanded
          backgroundColor={isOpen ? 'bg.muted' : undefined}
          trailing={
            <Span
              display="flex"
              justifyContent="center"
              width={6}
              flexShrink={0}
              marginInlineEnd={1}
            >
              <Chevron isOpen={isOpen} />
            </Span>
          }
          {...disclosure}
        />
      ) : (
        <HStack gap={1}>
          <Box flex={1} minWidth={0}>
            <NavButton
              icon={item.icon}
              href={href}
              label={label}
              isCurrent={isCurrent}
              isHighlighted={isHighlighted}
              isExpanded={isExpanded}
              disabled={!folder && item.disabled}
            />
          </Box>
          {isExpanded && children.length > 0 && (
            <IconButton
              size="2xs"
              variant="plain"
              aria-label={t('subpages', { label })}
              {...disclosure}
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
                isCurrent={childHref === activePath}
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
        // At the header/rail corner, above the nav rows.
        top={1}
        right={0}
        zIndex={1}
        transform="translate(50%, -50%)"
        variant="outline"
        backgroundColor="white"
        _hover={{ backgroundColor: 'gray.50' }}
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
  const activePath = closestPath(
    pathname,
    visibleGroups.flatMap(({ items }) => flattenItems(items).map(itemPath)),
  );

  return (
    <VStack
      position="relative"
      height="full"
      alignItems="stretch"
      // Toggle's offset; the mobile drawer has none
      paddingTop={children ? 4 : 0}
    >
      {children}

      {/* Desktop scroll padding keeps the first and last rows' rings visible. */}
      <VStack
        as="nav"
        aria-label={t('mainNav')}
        flex={1}
        minHeight={0}
        overflowY="auto"
        alignItems="stretch"
        gap={{ base: 4, lg: 3 }}
        paddingTop={{ base: 0, lg: 1 }}
        paddingBottom={{ base: 0, lg: 4 }}
        paddingInline={2}
        css={SCROLL_AREA_CSS}
      >
        {visibleGroups.map(({ title, items }, index) => (
          <VStack key={title} alignItems="stretch">
            {/* Fixed height; title and separator cross-fade in place. */}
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
              {index > 0 && (
                <Separator
                  position="absolute"
                  insetInline={0}
                  opacity={isExpanded ? 0 : 1}
                  aria-hidden={isExpanded}
                  css={FADE_CSS}
                />
              )}
            </Flex>
            <VStack alignItems="stretch" gap={1}>
              {items.map((item) => (
                <NavSection
                  key={isFolder(item) ? item.label : itemPath(item)}
                  item={item}
                  activePath={activePath}
                  isExpanded={isExpanded}
                />
              ))}
            </VStack>
          </VStack>
        ))}
      </VStack>
    </VStack>
  );
}
