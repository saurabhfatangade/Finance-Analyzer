import { Loader2, AlertTriangle, Inbox } from "lucide-react";

export function TableLoading({ colSpan }: { colSpan: number }) {
  return (
    <tr>
      <td colSpan={colSpan} className="py-10 text-center text-muted-foreground">
        <Loader2 className="animate-spin inline-block mr-2" size={15} />
        Loading...
      </td>
    </tr>
  );
}

export function TableEmpty({ colSpan, message = "No records found" }: { colSpan: number; message?: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="py-10 text-center text-muted-foreground text-sm">
        <Inbox className="inline-block mr-2 -mt-0.5" size={15} />
        {message}
      </td>
    </tr>
  );
}

export function TableError({ colSpan, message }: { colSpan: number; message?: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="py-10 text-center text-red-600 text-sm">
        <AlertTriangle className="inline-block mr-2 -mt-0.5" size={15} />
        {message ?? "Something went wrong loading this data."}
      </td>
    </tr>
  );
}
