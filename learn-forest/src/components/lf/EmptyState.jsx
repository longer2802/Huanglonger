export default function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="lf-card flex flex-col items-center px-6 py-10 text-center">
      {Icon && <Icon className="mb-3 h-10 w-10 text-primary" aria-hidden="true" />}
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1 text-sm text-muted-foreground">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
