"""CrewAI tool: fetch bids from GeM BidPlus."""

import asyncio
import json
from typing import Type

from pydantic import BaseModel, Field

try:
    from crewai.tools import BaseTool
    HAS_CREWAI = True
except ImportError:
    BaseTool = object  # type: ignore
    HAS_CREWAI = False


class GemFetchToolInput(BaseModel):
    """Input for GeM fetch tool."""

    keyword: str = Field(..., description="Search keyword for bids (e.g. laptop, pipe wrench)")
    max_pages: int = Field(default=2, description="Max pages to fetch (1-5)")


if HAS_CREWAI:

    class GemFetchTool(BaseTool):
        """Fetch bids from GeM BidPlus for a keyword."""

        name: str = "gem_bid_fetcher"
        description: str = (
            "Fetches government tender bids from GeM BidPlus (bidplus.gem.gov.in) for a given keyword. "
            "Returns a JSON list of bid objects with id, title, description, end_date, value, etc."
        )
        args_schema: Type[BaseModel] = GemFetchToolInput

        def _run(self, keyword: str = "", max_pages: int = 2) -> str:
            return asyncio.run(self._fetch(keyword, max_pages))

        async def _arun(self, keyword: str = "", max_pages: int = 2) -> str:
            return await self._fetch(keyword, max_pages)

        async def _fetch(self, keyword: str, max_pages: int) -> str:
            from app.services.gem_bidplus_client import fetch_all_bids_paginated
            bids = await fetch_all_bids_paginated(keyword=keyword or "", max_pages=max(1, min(max_pages, 5)))
            return json.dumps(bids, default=str, ensure_ascii=False)[:50000]
else:

    class GemFetchTool:
        """Stub when CrewAI not installed."""

        def _run(self, keyword: str = "", max_pages: int = 2) -> str:
            from app.services.gem_bidplus_client import fetch_all_bids_paginated
            bids = asyncio.run(fetch_all_bids_paginated(keyword=keyword, max_pages=max_pages))
            return json.dumps(bids, default=str, ensure_ascii=False)[:50000]
