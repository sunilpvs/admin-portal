import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import ContactTable from "./ContactTable";
import {
  getDirectoryContacts,
  getDirectoryContactTypes,
} from "../../services/admin/directoryService";

const Contact = () => {
  const [contacts, setContacts] = useState([]);
  const [contactTypes, setContactTypes] = useState([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [contactType, setContactType] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getDirectoryContactTypes()
      .then((response) => {
        if (active) {
          setContactTypes(response.data.contact_types || []);
        }
      })
      .catch((error) => {
        console.error("Failed to load contact type filters", error);
        toast.error("Failed to load contact type filters");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getDirectoryContacts({
      page,
      limit,
      search: searchTerm.trim(),
      contact_type: contactType,
    })
      .then((response) => {
        if (!active) return;
        setContacts(response.data.contacts || []);
        setTotal(response.data.total || 0);
      })
      .catch((error) => {
        console.error("Failed to load contacts", error);
        if (active) toast.error("Failed to load contacts");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, limit, searchTerm, contactType]);

  return (
    <ContactTable
      contacts={contacts}
      contactTypes={contactTypes}
      contactType={contactType}
      onContactTypeChange={(value) => {
        setContactType(value);
        setPage(1);
      }}
      currentPage={page}
      itemsPerPage={limit}
      total={total}
      loading={loading}
      onPageChange={setPage}
      onLimitChange={(value) => {
        setLimit(value);
        setPage(1);
      }}
      onSearch={(value) => {
        setSearchTerm(value);
        setPage(1);
      }}
      searchTerm={searchTerm}
    />
  );
};

export default Contact;
