import { Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { LinkItem, LinkList } from '../../shared/link-list';

interface LinkCategory {
  title: string;
  icon: string;
  links: readonly LinkItem[];
}

@Component({
  selector: 'app-links',
  imports: [MatIconModule, LinkList],
  templateUrl: './links.html',
  styleUrl: './links.scss',
})
export class LinksSection {
  protected readonly categories: readonly LinkCategory[] = [
    {
      title: $localize`Επίσημοι Οργανισμοί`,
      icon: 'account_balance',
      links: [
        {
          name: 'EASA',
          url: 'https://www.easa.europa.eu/',
          description: $localize`Ευρωπαϊκός Οργανισμός Ασφάλειας Πολιτικής Αεροπορίας`,
        },
        { name: $localize`ΥΠΑ`, url: 'https://www.ypa.gr/', description: $localize`Υπηρεσία Πολιτικής Αεροπορίας` },
        { name: $localize`ΑΠΑ`, url: 'https://www.hcaa.gov.gr/', description: $localize`Αρχή Πολιτικής Αεροπορίας` },
        { name: 'FAI', url: 'https://www.fai.org/', description: $localize`Παγκόσμια Αεραθλητική Ομοσπονδία` },
        { name: $localize`ΕΛΑΟ`, url: 'https://www.elao.website/', description: $localize`Ελληνική Αεραθλητική Ομοσπονδία` },
        {
          name: $localize`AOPA Ελλάδας`,
          url: 'https://www.aopa.gr/el/',
          description: $localize`Σύλλογος Ιδιοκτητών Αεροσκαφών - ελληνικό παράρτημα`,
        },
      ],
    },
    {
      title: $localize`Εκπαιδευτικό Υλικό`,
      icon: 'school',
      links: [
        { name: 'SKYbrary', url: 'https://www.skybrary.aero/', description: $localize`Διαδικτυακή Αεροπορική Βιβλιοθήκη` },
        {
          name: 'FAA Training Resources',
          url: 'https://www.faa.gov/training_testing/',
          description: $localize`Εκπαιδευτικό Υλικό της αμερικανικής Υπηρεσίας Πολιτικής Αεροπορίας`,
        },
      ],
    },
    {
      title: $localize`Αεροπλοΐα & Χάρτες`,
      icon: 'map',
      links: [
        {
          name: 'Aero Web GIS',
          url: 'https://geo-gishpc1.aegean.gr:446/AWG/?VER=4.10.1&BL=1&LAT=39.486&LON=22.385&ZL=10',
          description: 'Aeronautical Information Services',
        },
        {
          name: 'FlightRadar24',
          url: 'https://www.flightradar24.com/39.44,22.18/9',
          description: $localize`Διαδικτυακή Πλατφόρμα Παρακολούθησης Πτήσεων`,
        },
      ],
    },
  ];
}
