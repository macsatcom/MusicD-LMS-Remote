package Plugins::MallardHelper::ApiFavourites;

# THE HEART, SERVED BY LYRION (bug-list item 70, Step 3), in the server's shapes:
#   POST /mallard/api/favourites/toggle        { title, subtitle|artist, source?, image_key?, qobuz_id?, extid?, offset?, favourite? }
#   POST /mallard/api/favourites/add-multi     { items: [album…] }
#   POST /mallard/api/favourites/remove-multi  { items: [album…] }
# The app's own favourites (the store's "favourites") decide the answer; Lyrion's OWN Favorites ride along, best-effort
# and never silent (lms_reason ok | no-address | failed). `favorites` commands take no player; `add` doesn't
# de-duplicate on the command line, so the list is read first; `delete` by url, the only stable handle.
# Refused while a server mirrors the store (Store.pm mirrored), as every write of a document the server keeps.

use strict;
use Plugins::MallardHelper::Browse;
use Plugins::MallardHelper::Favourites;
use Plugins::MallardHelper::Index;
use Plugins::MallardHelper::Store;

sub posts { ('favourites/toggle' => \&_toggle, 'favourites/add-multi' => \&_addMulti, 'favourites/remove-multi' => \&_removeMulti) }

sub _busy {
	my $done = shift;
	return 0 unless Plugins::MallardHelper::Store::mirrored();
	$done->(409, { error => 'The Mallard server keeps your favourites while it runs: make this change there', server => \1 });
	return 1;
}

sub _rows { my ($d, $rev) = Plugins::MallardHelper::Store::doc('favourites'); (Plugins::MallardHelper::Favourites::rowsOf($d), $rev, ref $d eq 'HASH' ? $d : {}) }
sub _save { my ($rows, $rev, $doc) = @_; defined Plugins::MallardHelper::Store::put('favourites', { %$doc, entries => $rows }, $rev) }
sub _ask { my $r = eval { Slim::Control::Request::executeRequest(undef, [@_]) }; $r && !$r->isStatusError ? $r : undef }
sub _or { for (@_) { return $_ if defined $_ && "$_" ne '' } return undef }

# Every address in Lyrion's Favorites, decoded (an escaping difference must not make one look absent and add it twice).
sub _favUrls {
	my $r = _ask('favorites', 'items', 0, 999, 'want_url:1') or return undef;
	return { map { (Plugins::MallardHelper::Favourites::decodeUrlLoose($_->{url}) => 1) } grep { $_ && $_->{url} } @{ $r->getResult('loop_loop') || [] } };
}

# [album] added to (on) or taken from Lyrion's Favorites: { ok, url, reason, error }, never dies.
sub syncToLms {
	my ($ix, $album, $on) = @_;
	my $url = Plugins::MallardHelper::Favourites::lmsUrlFor($ix, $album, sub { Plugins::MallardHelper::Browse::findRecordByName($ix, @_) });
	return { ok => \0, url => undef, reason => 'no-address', error => 'not in the library yet' } unless $url;
	my $done = eval {
		if ($on) {
			my $have = _favUrls();
			unless ($have && $have->{ Plugins::MallardHelper::Favourites::decodeUrlLoose($url) }) {
				my $title = _or(Plugins::MallardHelper::Favourites::_str($album->{title})) // $url;
				_ask('favorites', 'add', "url:$url", "title:$title") or die "Lyrion refused the favourite\n";
			}
		}
		else { _ask('favorites', 'delete', "url:$url") or die "Lyrion refused the favourite\n" }
		1;
	};
	return $done ? { ok => \1, url => $url, reason => 'ok', error => undef } : { ok => \0, url => $url, reason => 'failed', error => do { (my $e = $@) =~ s/\s+$//; $e } };
}

sub _albumOf {
	my $b = shift;
	return { title => $b->{title}, artist => _or($b->{subtitle}, $b->{artist}) // '', source => _or($b->{source}), image_key => _or($b->{image_key}),
		qobuz_id => _or($b->{qobuz_id}), extid => _or($b->{extid}), offset => $b->{offset} };
}

sub _toggle {
	my ($q, $done) = @_;
	my $title = Plugins::MallardHelper::Favourites::_str($q->{title});
	return $done->(400, { error => 'title required' }) unless length $title;
	return if _busy($done);
	my $album = _albumOf({ %$q, title => $title });
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my ($rows, $rev, $doc) = _rows();
		my $t = Plugins::MallardHelper::Favourites::toggleRows($rows, $album, $q->{favourite}, int(time() * 1000));   # here first: it decides the answer
		my $on = ${ $t->{on} };
		$rows = $t->{rows};
		my $lms = syncToLms($ix, $album, $on);
		$rows = Plugins::MallardHelper::Favourites::addRow($rows, { %$album, lms_url => $lms->{url} }, int(time() * 1000))->{rows} if $on && ${ $lms->{ok} } && $lms->{url};
		_save($rows, $rev, $doc) or return $done->(409, { error => 'Your favourites changed at the same moment: try again' });
		$done->(200, { ok => \1, favourite => ($on ? \1 : \0), total => scalar @$rows, lms => $lms->{ok}, lms_reason => $lms->{reason}, lms_error => $lms->{error} });
	});
}

sub _multi {
	my ($q, $done, $adding) = @_;
	my $items = $q->{items};
	return $done->(400, { error => 'items required' }) unless ref $items eq 'ARRAY' && @$items;
	return if _busy($done);
	Plugins::MallardHelper::Index::ready(sub {
		my $ix = shift;
		my ($rows, $rev, $doc) = _rows();
		my ($n, $skipped, $ok, $failed) = (0, 0, 0, 0);
		for my $it (grep { ref $_ eq 'HASH' } @$items) {
			my $album = $adding ? _albumOf($it) : { %$it, artist => _or($it->{subtitle}, $it->{artist}) // '', offset => $it->{offset} };
			if ($adding) {
				my $r = Plugins::MallardHelper::Favourites::addRow($rows, $album, int(time() * 1000));
				unless ($r->{rec}) { $skipped++; next }
				$rows = $r->{rows};
			}
			else {
				my $r = Plugins::MallardHelper::Favourites::removeRow($rows, $it->{title}, $album->{artist});
				unless (${ $r->{had} }) { $skipped++; next }
				$rows = $r->{rows};
			}
			$n++;
			my $lms = syncToLms($ix, $album, $adding);   # one at a time: each add reads the list back first
			if (${ $lms->{ok} }) { $ok++; $rows = Plugins::MallardHelper::Favourites::addRow($rows, { %$album, lms_url => $lms->{url} }, int(time() * 1000))->{rows} if $adding && $lms->{url} }
			else { $failed++ }
		}
		_save($rows, $rev, $doc) or return $done->(409, { error => 'Your favourites changed at the same moment: try again' });
		$done->(200, { ok => \1, ($adding ? 'added' : 'removed') => $n, skipped => $skipped, total => scalar @$rows, lms_ok => $ok, lms_failed => $failed });
	});
}
sub _addMulti { _multi(@_, 1) }
sub _removeMulti { _multi(@_, 0) }

1;
