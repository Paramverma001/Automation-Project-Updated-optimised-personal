import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { BidDetailContent } from "./AllBids";
import { getBidById } from "../services/bidService";
import { PageSkeleton } from "../components/ui/PageSkeleton";
import ApplyWithTenderDocumentsModal from "../components/tender/ApplyWithTenderDocumentsModal";

export default function BidDetail() {
  const { bidId } = useParams();
  const navigate = useNavigate();
  const [applyOpen, setApplyOpen] = useState(false);
  const [bid, setBid] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!bidId) {
      setLoading(false);
      setError("No bid ID provided");
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    getBidById(bidId)
      .then((data) => {
        if (!cancelled) {
          setBid(data);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setBid(null);
          setError(err?.response?.data?.detail || err?.message || "Failed to load bid");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [bidId]);

  const handleClose = () => {
    navigate("/bids");
  };

  const bidTitle = bid?.title || bid?.bid_title || bid?.bid_number || "";

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto py-4">
        <p className="text-sm text-gray-500 mb-3">Loading bid…</p>
        <PageSkeleton rows={6} />
      </div>
    );
  }

  if (error || !bid) {
    return (
      <div className="max-w-2xl mx-auto p-6">
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
          <p className="text-red-700 font-medium">{error || "Bid not found"}</p>
          <button
            onClick={() => navigate("/bids")}
            className="mt-4 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700"
          >
            Back to Bids
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full bg-gray-50 -mx-8 -mt-6 -mb-8">
      <BidDetailContent
        bid={bid}
        onClose={handleClose}
        onStartTenderApply={() => setApplyOpen(true)}
      />
      <ApplyWithTenderDocumentsModal
        open={applyOpen}
        bidId={bidId}
        bidTitle={bidTitle}
        onClose={() => setApplyOpen(false)}
        onSuccess={() => navigate("/responses")}
      />
    </div>
  );
}
