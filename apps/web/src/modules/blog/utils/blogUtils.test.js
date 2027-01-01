import { describe, test, expect } from 'vitest';
import blogWorkspaceRoot from './blogWorkspaceRoot.js';
import describeFailure from './describeFailure.js';

const t = (key) => key;

describe('blogWorkspaceRoot', () => {
  test('starts the path at the workspace the page is shown in', () => {
    expect(blogWorkspaceRoot(t, 'hy', '/admin/blog').href).toBe('/hy/admin');
    expect(blogWorkspaceRoot(t, 'hy', '/marketing/posts').href).toBe('/hy');
  });
});

describe('describeFailure', () => {
  const OWN = 'blog.publishFailed';

  test('a rejected or unexplained request gets the action’s own message', () => {
    expect(describeFailure(t, { status: 422 }, OWN)).toBe(OWN);
    expect(describeFailure(t, {}, OWN)).toBe(OWN);
  });

  test('a cause of its own is named instead', () => {
    expect(describeFailure(t, { status: 403 }, OWN)).not.toBe(OWN);
  });
});
