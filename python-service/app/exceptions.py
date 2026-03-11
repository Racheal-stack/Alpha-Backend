class DuplicateBriefingError(Exception):
    """Raised when attempting to create a briefing for an already-analyzed company+analyst combination."""

    def __init__(self, ticker: str, analyst_name: str | None = None) -> None:
        self.ticker = ticker
        self.analyst_name = analyst_name
        msg = f"Briefing for ticker '{ticker}' already exists"
        if analyst_name:
            msg += f" by analyst '{analyst_name}'"
        super().__init__(msg)
