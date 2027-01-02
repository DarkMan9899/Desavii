/**
 * The frame of every workspace page: the path from the Dashboard (which
 * itself has none), the page's one heading with what the page is for and
 * its main actions, then the page's sections one below another.
 */

import PropTypes from 'prop-types';
import { useLocation } from 'react-router-dom';
import { Section, Stack } from '@desavii/ui/components/layout';
import PageHeader from '../PageHeader/PageHeader.jsx';

export default function WorkspacePage({
  home,
  title,
  description = undefined,
  trail = [],
  actions = undefined,
  children,
}) {
  const { pathname } = useLocation();
  const path = [
    home,
    ...trail.map((page) => ({
      label: page.label,
      href: `${home.href}/${page.path}`,
    })),
    { label: title, href: pathname },
  ];

  return (
    <Section spacing="default">
      <PageHeader
        title={title}
        summary={description}
        breadcrumbs={pathname === home.href ? [] : path}
        actions={actions}
      />
      <Stack gap="6">{children}</Stack>
    </Section>
  );
}

WorkspacePage.propTypes = {
  // The Dashboard of the workspace this page belongs to.
  home: PropTypes.shape({
    label: PropTypes.string.isRequired,
    href: PropTypes.string.isRequired,
  }).isRequired,
  title: PropTypes.string.isRequired,
  description: PropTypes.string,
  // The pages between the Dashboard and this one.
  trail: PropTypes.arrayOf(
    PropTypes.shape({
      label: PropTypes.string.isRequired,
      path: PropTypes.string.isRequired,
    }),
  ),
  actions: PropTypes.node,
  children: PropTypes.node.isRequired,
};
