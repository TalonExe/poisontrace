import React from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Breadcrumb,
  Breadcrumbs,
  Link as AriaLink,
  RouterProvider as AriaRouterProvider,
} from "react-aria-components";
import { routes } from "../../utils/router";
import brandMark from "./poisontrace-mark.webp";
import {
  signOutAndRedirect,
  userDisplayName,
  userInitials,
} from "../../utils/userArea";

export function AuthenticatedHeader({
  user,
  auth,
  onSignedOut,
  subtitle,
  leadingAction,
  accountAction,
  workspaceLabel,
  className = "",
}) {
  const navigate = useNavigate();
  const displayName = userDisplayName(user);
  const dashboard = user?.role === "analyst";
  const Brand = dashboard ? Link : "div";
  return (
    <header className={`authenticated-header ${className}`.trim()}>
      <div className="brand">
        {leadingAction}
        <Brand className="brand-content" {...(dashboard ? { to: routes.activity, "aria-label": "Litmus dashboard" } : {})}>
          <img className="logo" src={brandMark} alt="" width="32" height="32" />
          <div>
            <strong>Litmus</strong>
            {subtitle && <small>{subtitle}</small>}
          </div>
        </Brand>
      </div>
      <div className="authenticated-user">
        {workspaceLabel && (
          <>
            <AriaRouterProvider navigate={(to) => navigate({ to })}>
              <nav aria-label="Breadcrumbs" className="workspace-location">
                <Breadcrumbs aria-label="Breadcrumb trail">
                  <Breadcrumb>
                    <AriaLink href={routes.activity}>Workspace</AriaLink>
                    <span aria-hidden="true">&gt;</span>
                  </Breadcrumb>
                  <Breadcrumb><AriaLink>{workspaceLabel}</AriaLink></Breadcrumb>
                </Breadcrumbs>
              </nav>
            </AriaRouterProvider>
            <Link to={routes.dashboard} className="run-button workspace-create">New experiment</Link>
          </>
        )}
        <span className="avatar" aria-hidden="true">
          {userInitials(user)}
        </span>
        <div className="authenticated-user-copy">
          <strong>{displayName}</strong>
        </div>
        {accountAction}
        <button
          className="text-button sign-out-button"
          onClick={() => signOutAndRedirect(auth, onSignedOut)}
        >
          Sign out
        </button>
      </div>
    </header>
  );
}
